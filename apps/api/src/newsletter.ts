import { Hono } from "hono";
import { Resend } from "resend";
import type { AppEnv } from "./session";

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const newsletterRoutes = new Hono<AppEnv>().post("/newsletter/subscribe", async (c) => {
  const body = await c.req.json<{ email?: unknown; source?: unknown }>().catch(() => ({}) as { email?: unknown; source?: unknown });
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!emailRegex.test(email)) return c.json({ success: false, error: "Email inválido" }, 400);
  const source = typeof body.source === "string" ? body.source : "landing-page";

  await c.env.DB.prepare("INSERT OR IGNORE INTO newsletter (email, source) VALUES (?, ?)").bind(email, source).run();

  // o email já está salvo: falha do Resend não pode perder o inscrito
  try {
    const { error } = await new Resend(c.env.RESEND_API_KEY).contacts.create({ email, audienceId: c.env.RESEND_AUDIENCE_ID });
    if (error) console.error("Resend sync error:", error);
  } catch (e) {
    console.error("Resend sync error:", e);
  }
  return c.json({ success: true, message: "Email cadastrado com sucesso!" });
});
