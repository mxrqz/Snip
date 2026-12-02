import { Hono } from "hono";
import { verifyPassword } from "./crypto";
import { clickInfo } from "./clickInfo";
import type { AppEnv } from "./session";

const RESERVED = ["dashboard", "login", "analytics", "protected", "expired", "api", "assets"];

// clique + contador na mesma batch: dashboard soma links.clicks, analytics conta clicks
const recordClick = async (env: Env, req: Request, code: string) => {
  try {
    await writeClick(env, req, code);
  } catch (e) {
    console.error("click write failed", e);
  }
};

const writeClick = async (env: Env, req: Request, code: string) => {
  const i = await clickInfo(req, env.IP_SALT);
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO clicks (code, ip_hash, country, region, city, device, browser, os, referer, utm_source, utm_medium, utm_campaign) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).bind(code, i.ip_hash, i.country, i.region, i.city, i.device, i.browser, i.os, i.referer, i.utm_source, i.utm_medium, i.utm_campaign),
    env.DB.prepare("UPDATE links SET clicks = clicks + 1, last_click_at = unixepoch() WHERE code = ?").bind(code),
  ]);
};

type Link = { url: string; password_hash: string | null; expires_at: number | null };

export const redirectRoutes = new Hono<AppEnv>()
  .post("/verify-password", async (c) => {
    const { shortCode, password } = await c.req.json<{ shortCode?: unknown; password?: unknown }>().catch(() => ({}) as any);
    if (typeof shortCode !== "string" || typeof password !== "string")
      return c.json({ success: false, error: "Parâmetros inválidos" }, 400);
    const l = await c.env.DB.prepare("SELECT url, password_hash, expires_at FROM links WHERE code = ?")
      .bind(shortCode)
      .first<Link>();
    if (!l) return c.json({ success: false, error: "Link não encontrado" }, 404);
    if (l.expires_at != null && l.expires_at <= Date.now() / 1000) return c.json({ success: true, valid: false });
    if (l.password_hash && !(await verifyPassword(password, l.password_hash)))
      return c.json({ success: true, valid: false });
    c.executionCtx.waitUntil(recordClick(c.env, c.req.raw, shortCode));
    return c.json({ success: true, valid: true, url: l.url });
  });

export const redirectCode = new Hono<AppEnv>().get("/:code", async (c) => {
  const code = c.req.param("code");
  const l = RESERVED.includes(code)
    ? null
    : await c.env.DB.prepare("SELECT url, password_hash, expires_at FROM links WHERE code = ?").bind(code).first<Link>();
  if (!l) return c.env.ASSETS.fetch(c.req.raw);
  if (l.expires_at != null && l.expires_at <= Date.now() / 1000) return c.redirect("/expired", 302);
  if (l.password_hash) return c.redirect(`/protected/${code}`, 302);
  c.executionCtx.waitUntil(recordClick(c.env, c.req.raw, code));
  return c.redirect(l.url, 302);
});
