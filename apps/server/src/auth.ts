import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

/** Mots de passe : scrypt avec un sel par compte. Le mot de passe lui-même n'est jamais gardé. */
const N = 16384;
const derive = (password: string, salt: Buffer, n: number) =>
  new Promise<Buffer>((done, fail) => scrypt(password.normalize("NFKC"), salt, 32, { N: n, r: 8, p: 1 }, (e, key) => (e ? fail(e) : done(key))));

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${N}$${salt.toString("base64")}$${(await derive(password, salt, N)).toString("base64")}`;
}
export async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [kind, n, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !n || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const actual = await derive(password, Buffer.from(salt, "base64"), Number(n));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** Jeton gardé par le navigateur pour rentrer sans mot de passe. Seule son empreinte est enregistrée. */
export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Freine les essais de mots de passe : 5 échecs par nom, puis une minute d'attente. */
export class Throttle {
  private fails = new Map<string, { count: number; until: number }>();
  blocked(key: string, now = Date.now()) { const f = this.fails.get(key); return f !== undefined && f.count >= 5 && now < f.until; }
  fail(key: string, now = Date.now()) {
    const f = this.fails.get(key);
    this.fails.set(key, { count: f && now < f.until ? f.count + 1 : 1, until: now + 60_000 });
    if (this.fails.size > 5000) for (const [k, v] of this.fails) if (now >= v.until) this.fails.delete(k);
  }
  clear(key: string) { this.fails.delete(key); }
}
