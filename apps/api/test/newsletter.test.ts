import { env } from "cloudflare:workers";
import { afterEach, expect, it, vi } from "vitest";
import { fetch } from "./helpers";

afterEach(() => vi.restoreAllMocks());

const resendOk = () =>
  vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ id: "c1" }));
const subscribe = (email: unknown) =>
  fetch("/api/newsletter/subscribe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, source: "landing-page" }),
  });
const rows = (email: string) =>
  env.DB.prepare("SELECT email, source FROM newsletter WHERE email = ?").bind(email).all();

it("mesmo email duas vezes: 200 e uma linha, normalizado", async () => {
  const spy = resendOk();
  for (const e of [" Foo@Bar.com ", "foo@bar.com"]) {
    const res = await subscribe(e);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, message: "Email cadastrado com sucesso!" });
  }
  expect((await rows("foo@bar.com")).results).toEqual([{ email: "foo@bar.com", source: "landing-page" }]);
  expect(spy.mock.calls[0][0] instanceof Request ? spy.mock.calls[0][0].url : String(spy.mock.calls[0][0])).toContain("resend.com");
});

it("email invalido: 400", async () => {
  const spy = resendOk();
  for (const e of ["nope", "a@b", "", undefined]) {
    const res = await subscribe(e);
    expect(res.status).toBe(400);
    expect((await res.json()) as any).toMatchObject({ success: false });
  }
  expect(spy).not.toHaveBeenCalled();
});

it("Resend falha: ainda 200, salvo, erro logado", async () => {
  vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response("{}", { status: 500 }));
  const err = vi.spyOn(console, "error").mockImplementation(() => {});
  const res = await subscribe("down@resend.com");
  expect(res.status).toBe(200);
  expect((await rows("down@resend.com")).results).toHaveLength(1);
  expect(err).toHaveBeenCalled();
});
