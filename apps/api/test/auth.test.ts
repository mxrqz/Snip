import { expect, it } from "vitest";
import { fetch, signUp } from "./helpers";

it("signup, sessão e rota protegida", async () => {
  const { res, cookie } = await signUp("a@b.co");
  expect(res.status).toBe(200);
  expect(cookie).toBeTruthy();

  const anon = await fetch("/api/dashboard/stats");
  expect(anon.status).toBe(401);
  expect(await anon.json()).toEqual({ success: false, error: "Não autenticado" });

  const authed = await fetch("/api/dashboard/stats", { headers: { cookie } });
  expect(authed.status).toBe(200);
});
