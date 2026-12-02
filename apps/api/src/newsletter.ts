import { Hono } from "hono";
import type { AppEnv } from "./session";

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const newsletterRoutes = new Hono<AppEnv>().post("/newsletter/subscribe", async (c) => {
  const body = await c.req.json<{ email?: unknown; source?: unknown }>().catch(() => ({}) as { email?: unknown; source?: unknown });
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!emailRegex.test(email)) return c.json({ success: false, error: "Email inválido" }, 400);
  const source = typeof body.source === "string" ? body.source : "landing-page";

  await c.env.DB.prepare("INSERT OR IGNORE INTO newsletter (email, source) VALUES (?, ?)").bind(email, source).run();

  return c.json({ success: true, message: "Email cadastrado com sucesso!" });
});
