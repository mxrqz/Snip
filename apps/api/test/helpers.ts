import { exports } from "cloudflare:workers";

export const fetch = (path: string, init?: RequestInit) =>
  exports.default.fetch(`http://localhost:8787${path}`, {
    ...init,
    headers: { origin: "http://localhost:8787", ...init?.headers },
  });

export const signUp = async (email: string) => {
  const res = await fetch("/api/auth/sign-up/email", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: "senha-forte-123", name: "A" }),
  });
  return { res, cookie: res.headers.get("set-cookie")?.split(";")[0] ?? "" };
};
