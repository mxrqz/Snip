import { env } from "cloudflare:workers";
import { expect, it, vi } from "vitest";
import { hashPassword, verifyPassword } from "../src/crypto";
import { fetch, signUp } from "./helpers";

const seed = (code: string, o: { password_hash?: string; expires_at?: number } = {}) =>
  env.DB.prepare("INSERT INTO links (code, url, password_hash, expires_at) VALUES (?, 'https://destino.com/x', ?, ?)")
    .bind(code, o.password_hash ?? null, o.expires_at ?? null)
    .run();

const get = (path: string, headers?: Record<string, string>) => fetch(path, { redirect: "manual", headers });
const counts = (code: string) =>
  env.DB.batch([
    env.DB.prepare("SELECT clicks FROM links WHERE code = ?").bind(code),
    env.DB.prepare("SELECT COUNT(*) n FROM clicks WHERE code = ?").bind(code),
  ]).then(([l, c]) => [(l.results[0] as any).clicks, (c.results[0] as any).n]);
const verify = (shortCode: string, password: string) =>
  fetch("/api/verify-password", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ shortCode, password }),
  });

it("redireciona e registra clique em waitUntil", async () => {
  await seed("abcde");
  const res = await get("/abcde", {
    "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Version/17.0 Mobile Safari/604.1",
    referer: "https://www.google.com/search?utm_source=news&utm_medium=email&utm_campaign=x",
    "cf-connecting-ip": "1.2.3.4",
  });
  expect(res.status).toBe(302);
  expect(res.headers.get("location")).toBe("https://destino.com/x");
  await vi.waitFor(async () => expect(await counts("abcde")).toEqual([1, 1]));
  const c = (await env.DB.prepare("SELECT * FROM clicks WHERE code = 'abcde'").first<any>())!;
  expect(c).toMatchObject({ device: "mobile", browser: "Safari", utm_source: "news", utm_medium: "email", utm_campaign: "x" });
  expect(c.ip_hash).toMatch(/^[0-9a-f]{64}$/);
});

it("sem UA nem cf: não quebra", async () => {
  await seed("noua1");
  expect((await get("/noua1")).status).toBe(302);
  await vi.waitFor(async () => expect(await counts("noua1")).toEqual([1, 1]));
});

it("rota do SPA e código inexistente vêm do ASSETS", async () => {
  await seed("login"); // código colide com rota reservada
  for (const p of ["/login", "/dashboard", "/nope1", "/analytics/x"]) {
    const res = await get(p);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("<title>spa</title>");
  }
});

it("expirado: 302 /expired, sem clique", async () => {
  await seed("exp01", { expires_at: 1000 });
  const res = await get("/exp01");
  expect(res.status).toBe(302);
  expect(res.headers.get("location")).toBe("/expired");
  expect(await counts("exp01")).toEqual([0, 0]);
});

it("com senha: 302 /protected/:code sem vazar url; ?password= ignorado", async () => {
  await seed("abcdf", { password_hash: await hashPassword("segredo") });
  for (const q of ["", "?password=segredo"]) {
    const res = await get(`/abcdf${q}`);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/protected/abcdf");
    expect(await res.text()).not.toContain("destino.com");
  }
  expect(await counts("abcdf")).toEqual([0, 0]);
});

it("verify-password: errado sem url e sem clique; certo com url e clique", async () => {
  await seed("pw001", { password_hash: await hashPassword("segredo") });
  expect(await (await verify("pw001", "errada")).json()).toEqual({ success: true, valid: false });
  expect(await counts("pw001")).toEqual([0, 0]);
  expect(await (await verify("pw001", "segredo")).json()).toEqual({ success: true, valid: true, url: "https://destino.com/x" });
  await vi.waitFor(async () => expect(await counts("pw001")).toEqual([1, 1]));
  expect((await verify("nope1", "x")).status).toBe(404);
});

it("verifyPassword rejeita iterações fora de 1..1_000_000", async () => {
  for (const n of ["0", "1e9", "2000000", "abc"]) expect(await verifyPassword("a", `pbkdf2$${n}$AAAA$AAAA`)).toBe(false);
});

it("dashboard: page enorme é 400", async () => {
  const { cookie } = await signUp("big-a@x.com");
  expect((await fetch("/api/dashboard/links?page=1000001", { headers: { cookie } })).status).toBe(400);
});

it("verify-password: link expirado não devolve url nem registra clique", async () => {
  await seed("pwexp", { password_hash: await hashPassword("segredo"), expires_at: 1000 });
  await seed("exp02", { expires_at: 1000 });
  for (const [code, pw] of [["pwexp", "segredo"], ["exp02", "x"]]) {
    expect(await (await verify(code, pw)).json()).toEqual({ success: true, valid: false });
    expect(await counts(code)).toEqual([0, 0]);
  }
});
