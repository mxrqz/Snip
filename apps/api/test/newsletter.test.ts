import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { fetch } from "./helpers";

const subscribe = (email: unknown) =>
  fetch("/api/newsletter/subscribe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, source: "landing-page" }),
  });
const rows = (email: string) =>
  env.DB.prepare("SELECT email, source FROM newsletter WHERE email = ?").bind(email).all();

it("mesmo email duas vezes: 200 e uma linha, normalizado", async () => {
  for (const e of [" Foo@Bar.com ", "foo@bar.com"]) {
    const res = await subscribe(e);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, message: "Email cadastrado com sucesso!" });
  }
  expect((await rows("foo@bar.com")).results).toEqual([{ email: "foo@bar.com", source: "landing-page" }]);
});

it("email invalido: 400", async () => {
  for (const e of ["nope", "a@b", "", undefined]) {
    const res = await subscribe(e);
    expect(res.status).toBe(400);
    expect((await res.json()) as any).toMatchObject({ success: false });
  }
});
