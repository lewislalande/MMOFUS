import type { Character } from "@mmo/game-core";

/** Un compte et son unique personnage, tel qu'enregistré. */
export type Account = {
  id: string;
  name: string;
  passwordHash: string;
  tokenHash: string | null;
  hero: Character;
  x: number;
  y: number;
  autoJoin: boolean;
};

export const nameKey = (name: string) => name.toLocaleLowerCase("fr");

export interface Store {
  /** Faux si les personnages sont perdus à l'arrêt du serveur. */
  readonly durable: boolean;
  byName(name: string): Promise<Account | null>;
  byToken(tokenHash: string): Promise<Account | null>;
  /** Faux si le nom est déjà pris. */
  create(a: Account): Promise<boolean>;
  save(a: Account): Promise<void>;
}

/** Sans base de données : tests, développement, ou hébergement pas encore configuré. */
export class MemoryStore implements Store {
  readonly durable = false;
  private rows = new Map<string, Account>();
  async byName(name: string) { return this.find((a) => nameKey(a.name) === nameKey(name)); }
  async byToken(hash: string) { return this.find((a) => a.tokenHash === hash); }
  async create(a: Account) {
    if (await this.byName(a.name)) return false;
    this.rows.set(a.id, structuredClone(a));
    return true;
  }
  async save(a: Account) { this.rows.set(a.id, structuredClone(a)); }
  private find(ok: (a: Account) => boolean) { const a = [...this.rows.values()].find(ok); return a ? structuredClone(a) : null; }
}

type Row = {
  id: string; name: string; name_key: string; password_hash: string; token_hash: string | null; hero: Character; x: number; y: number;
  auto_join: boolean; updated_at: string;
};

/** Table `mmofus_accounts` de Supabase, lue et écrite uniquement par le serveur avec la clé secrète. */
export class SupabaseStore implements Store {
  readonly durable = true;
  private url: string;
  private headers: Record<string, string>;

  constructor(url: string, secretKey: string) {
    this.url = `${url.replace(/\/+$/, "")}/rest/v1/mmofus_accounts`;
    this.headers = { apikey: secretKey, "Content-Type": "application/json" };
    // Les anciennes clés « service_role » sont des jetons, à envoyer aussi ici.
    if (secretKey.startsWith("eyJ")) this.headers.Authorization = `Bearer ${secretKey}`;
  }

  byName(name: string) { return this.one(`name_key=eq.${encodeURIComponent(nameKey(name))}`); }
  byToken(hash: string) { return this.one(`token_hash=eq.${encodeURIComponent(hash)}`); }
  async create(a: Account) {
    const r = await this.call("", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(this.row(a)) });
    if (r.status === 409) return false;
    await this.check(r);
    return true;
  }
  async save(a: Account) {
    await this.check(await this.call(`?id=eq.${a.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(this.row(a)) }));
  }

  private async one(filter: string): Promise<Account | null> {
    const r = await this.call(`?${filter}&limit=1`, {});
    await this.check(r);
    const [row] = (await r.json()) as Row[];
    return row ? { id: row.id, name: row.name, passwordHash: row.password_hash, tokenHash: row.token_hash, hero: row.hero, x: row.x, y: row.y, autoJoin: row.auto_join } : null;
  }
  private row(a: Account): Row {
    return {
      id: a.id, name: a.name, name_key: nameKey(a.name), password_hash: a.passwordHash, token_hash: a.tokenHash, hero: a.hero, x: a.x, y: a.y,
      auto_join: a.autoJoin, updated_at: new Date().toISOString(),
    };
  }
  private call(path: string, init: RequestInit) {
    return fetch(this.url + path, { ...init, headers: { ...this.headers, ...init.headers }, signal: AbortSignal.timeout(8000) });
  }
  private async check(r: Response) {
    // Le corps peut aider au diagnostic ; il ne contient jamais la clé.
    if (!r.ok) throw new Error(`Supabase ${r.status} : ${(await r.text()).slice(0, 300)}`);
  }
}

export function storeFromEnv(env: NodeJS.ProcessEnv = process.env): Store {
  const { SUPABASE_URL, SUPABASE_SECRET_KEY } = env;
  return SUPABASE_URL && SUPABASE_SECRET_KEY ? new SupabaseStore(SUPABASE_URL, SUPABASE_SECRET_KEY) : new MemoryStore();
}
