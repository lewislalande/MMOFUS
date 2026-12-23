import { createServer } from "node:http";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { loadContent } from "@mmo/content";
import { createCharacter } from "@mmo/game-core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { checkPassword, hashPassword, hashToken, newToken } from "../src/auth.ts";
import { SupabaseStore } from "../src/store.ts";
import type { Account } from "../src/store.ts";

// Imite l'interface REST de Supabase, contrainte d'unicité comprise.
type Row = Record<string, unknown>;
const rows: Row[] = [];
const seen: Record<string, unknown>[] = [];
let http: Server, store: SupabaseStore;
beforeAll(async () => {
  http = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => { body += d; }).on("end", () => {
      seen.push(req.headers);
      const url = new URL(req.url!, "http://x");
      if (req.headers.apikey !== "sb_secret_test") return res.writeHead(401).end("{}");
      const match = (r: Row) => [...url.searchParams].every(([k, v]) => !v.startsWith("eq.") || String(r[k]) === v.slice(3));
      if (req.method === "GET") return res.writeHead(200).end(JSON.stringify(rows.filter(match).slice(0, 1)));
      const row = JSON.parse(body) as Row;
      if (req.method === "POST") {
        if (rows.some((r) => r.name_key === row.name_key)) return res.writeHead(409).end("{}");
        rows.push(row);
        return res.writeHead(201).end();
      }
      rows.filter(match).forEach((r) => Object.assign(r, row));
      res.writeHead(204).end();
    });
  });
  await new Promise<void>((done) => http.listen(0, done));
  store = new SupabaseStore(`http://localhost:${(http.address() as AddressInfo).port}/`, "sb_secret_test");
});
afterAll(() => { http.close(); });

const account = (name: string): Account => ({
  id: crypto.randomUUID(), name, passwordHash: "scrypt$x", tokenHash: hashToken(name), x: 1.5, y: 2.5, autoJoin: true,
  hero: createCharacter(loadContent(), { id: "h", name, creature: "ondil", spells: ["tison"] }),
});

test("créer, relire par nom ou jeton, puis modifier un compte", async () => {
  const a = account("Zoé & Co");
  expect(await store.create(a)).toBe(true);
  expect(await store.create(account("ZOÉ & CO"))).toBe(false);
  expect(await store.byName("zoé & co")).toEqual(a);
  a.hero.xp = 42;
  await store.save(a);
  expect((await store.byToken(hashToken("Zoé & Co")))!.hero.xp).toBe(42);
  expect(await store.byName("personne")).toBeNull();
  expect(seen[0]).not.toHaveProperty("authorization");
});
test("une mauvaise clé donne une erreur claire, sans la révéler", async () => {
  const bad = new SupabaseStore(`http://localhost:${(http.address() as AddressInfo).port}`, "sb_secret_faux");
  await expect(bad.byName("x")).rejects.toThrow(/Supabase 401/);
  await expect(bad.byName("x")).rejects.not.toThrow(/sb_secret/);
});
test("mots de passe : sel différent à chaque fois, vérification juste", async () => {
  const [h1, h2] = [await hashPassword("bonjour"), await hashPassword("bonjour")];
  expect(h1).not.toBe(h2);
  expect(await checkPassword("bonjour", h1)).toBe(true);
  expect(await checkPassword("Bonjour", h1)).toBe(false);
  expect(await checkPassword("bonjour", "n'importe quoi")).toBe(false);
  expect(newToken()).not.toBe(newToken());
});
