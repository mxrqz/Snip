import { Hono } from "hono";
import { requireUser, type AppEnv } from "./session";

export const notFound = { success: false, error: "Link não encontrado" } as const;

type LinkRow = {
  code: string;
  url: string;
  user_id: string;
  password_hash: string | null;
  expires_at: number | null;
  clicks: number;
  last_click_at: number | null;
  created_at: number;
};

const iso = (s: number | null) => (s == null ? null : new Date(s * 1000).toISOString());

// só o dono enxerga o link; "não existe" e "é de outro" são indistinguíveis
export const ownedLink = (db: D1Database, code: string, userId: string) =>
  db.prepare("SELECT * FROM links WHERE code = ? AND user_id = ?").bind(code, userId).first<LinkRow>();

const toDto = (l: LinkRow, baseUrl: string) => ({
  shortCode: l.code,
  originalUrl: l.url,
  shortUrl: `${baseUrl}/${l.code}`,
  analyticsUrl: `${baseUrl}/analytics/${l.code}`,
  userId: l.user_id,
  createdAt: iso(l.created_at),
  expiresAt: iso(l.expires_at),
  lastClickAt: iso(l.last_click_at),
  // o dashboard só testa se é truthy; nunca expõe o hash
  password: l.password_hash ? "••••••" : null,
  hasPassword: !!l.password_hash,
  clicks: l.clicks,
});

export const dashboardRoutes = new Hono<AppEnv>()
  .get("/dashboard/stats", requireUser, async (c) => {
    const uid = c.var.user!.id;
    const startOfDay = Math.floor(Date.now() / 86400000) * 86400;
    const r = await c.env.DB.batch([
      c.env.DB.prepare("SELECT COUNT(*) n, COALESCE(SUM(clicks), 0) s FROM links WHERE user_id = ?").bind(uid),
      c.env.DB.prepare(
        "SELECT COUNT(*) n FROM clicks JOIN links ON links.code = clicks.code WHERE links.user_id = ? AND clicks.at >= ?",
      ).bind(uid, startOfDay),
    ]);
    const t = r[0].results[0] as { n: number; s: number };
    const today = r[1].results[0] as { n: number };
    return c.json({ success: true, data: { totalLinks: t.n, totalClicks: t.s, todayClicks: today.n } });
  })
  .get("/dashboard/links", requireUser, async (c) => {
    const page = Number(c.req.query("page") ?? 1);
    const limit = Number(c.req.query("limit") ?? 20);
    if (!Number.isInteger(page) || !Number.isInteger(limit) || page < 1 || page > 1_000_000 || limit < 1 || limit > 100)
      return c.json({ success: false, error: "Parâmetros de paginação inválidos" }, 400);

    const uid = c.var.user!.id;
    const offset = (page - 1) * limit;
    const [rows, count] = await c.env.DB.batch([
      c.env.DB.prepare("SELECT * FROM links WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?").bind(uid, limit, offset),
      c.env.DB.prepare("SELECT COUNT(*) n FROM links WHERE user_id = ?").bind(uid),
    ]);
    const totalCount = (count.results[0] as { n: number }).n;
    return c.json({
      success: true,
      data: {
        links: (rows.results as LinkRow[]).map((l) => toDto(l, c.env.BASE_URL)),
        totalCount,
        hasMore: offset + limit < totalCount,
      },
    });
  })
  .get("/dashboard/links/:code", requireUser, async (c) => {
    const l = await ownedLink(c.env.DB, c.req.param("code"), c.var.user!.id);
    return l ? c.json({ success: true, data: toDto(l, c.env.BASE_URL) }) : c.json(notFound, 404);
  });
