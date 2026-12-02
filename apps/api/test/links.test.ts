import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { hashPassword, verifyPassword } from "../src/crypto";
import { fetch, signUp } from "./helpers";

const post = (path: string, body: unknown, cookie?: string) =>
  fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie && { cookie }) },
    body: JSON.stringify(body),
  });

it("hashPassword/verifyPassword", async () => {
  const h = await hashPassword("abc");
  expect(h).toMatch(/^pbkdf2\$100000\$/);
  expect(await verifyPassword("abc", h)).toBe(true);
  expect(await verifyPassword("x", h)).toBe(false);
});

it("50 links públicos: codes distintos de 5 chars", async () => {
  const codes = new Set<string>();
  for (let i = 0; i < 50; i++) {
    const res = await post("/api/public/encurtar", { url: "https://exemplo.com" });
    expect(res.status).toBe(201);
    const { data } = (await res.json()) as any;
    expect(data.shortCode).toHaveLength(5);
    expect(data.shortUrl).toBe(`${env.BASE_URL}/${data.shortCode}`);
    codes.add(data.shortCode);
  }
  expect(codes.size).toBe(50);
});

it("rejeita url maliciosa ou sem ponto", async () => {
  for (const url of ["javascript:alert(1)", "data:text/html,x", "ftp://a.com/x", "localhost"]) {
    expect((await post("/api/public/encurtar", { url })).status).toBe(400);
  }
});

it("normaliza url sem protocolo", async () => {
  const res = await post("/api/public/encurtar", { url: "exemplo.com" });
  const { data } = (await res.json()) as any;
  const row = await env.DB.prepare("SELECT url FROM links WHERE code=?").bind(data.shortCode).first();
  expect(row!.url).toBe("https://exemplo.com/");
});

it("POST /api/encurtar exige login, grava senha com hash e expiração", async () => {
  expect((await post("/api/encurtar", { url: "exemplo.com" })).status).toBe(401);

  const { cookie } = await signUp("links@b.co");
  const expiresAt = new Date(Date.now() + 86_400_000).toISOString();
  const res = await post("/api/encurtar", { url: "exemplo.com", password: "segredo", expiresAt }, cookie);
  expect(res.status).toBe(201);
  const { success, data } = (await res.json()) as any;
  expect(success).toBe(true);
  expect(data.analyticsUrl).toBe(`${env.BASE_URL}/analytics/${data.shortCode}`);
  expect(data.originalUrl).toBe("https://exemplo.com/");
  expect(data.password).toBeNull();

  const row = await env.DB.prepare("SELECT password_hash, expires_at, user_id FROM links WHERE code=?")
    .bind(data.shortCode).first<any>();
  expect(row.password_hash).toMatch(/^pbkdf2\$/);
  expect(row.expires_at).toBe(Math.floor(Date.parse(expiresAt) / 1000));
  expect(row.user_id).toBeTruthy();

  const past = await post("/api/encurtar", { url: "exemplo.com", expiresAt: "2020-01-01T00:00:00Z" }, cookie);
  expect(past.status).toBe(400);
});
