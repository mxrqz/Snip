import { exports } from "cloudflare:workers";
import { expect, it } from "vitest";

const fetch = (path: string, init?: RequestInit) =>
  exports.default.fetch(`http://localhost:8787${path}`, {
    ...init,
    headers: { origin: "http://localhost:8787", ...init?.headers },
  });

it("signup, sessão e rota protegida", async () => {
  const res = await fetch("/api/auth/sign-up/email", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "a@b.co", password: "senha-forte-123", name: "A" }),
  });
  expect(res.status).toBe(200);
  const cookie = res.headers.get("set-cookie");
  expect(cookie).toBeTruthy();

  const anon = await fetch("/api/dashboard/stats");
  expect(anon.status).toBe(401);
  expect(await anon.json()).toEqual({ success: false, error: "Não autenticado" });

  const authed = await fetch("/api/dashboard/stats", {
    headers: { cookie: cookie!.split(";")[0] },
  });
  expect(authed.status).toBe(200);
});
