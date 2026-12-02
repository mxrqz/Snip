import { Hono } from "hono";
import { notFound, ownedLink } from "./dashboard";
import { requireUser, type AppEnv } from "./session";

// chave da resposta -> coluna de clicks (valores fixos, nunca input do usuário)
const breakdowns = {
  countries: "country",
  regions: "region",
  cities: "city",
  devices: "device",
  browsers: "browser",
  operatingSystems: "os",
  referrers: "referer",
  utmSources: "utm_source",
  utmMediums: "utm_medium",
  utmCampaigns: "utm_campaign",
} as const;

export const analyticsRoutes = new Hono<AppEnv>().get("/analytics/:code", requireUser, async (c) => {
  const code = c.req.param("code");
  const link = await ownedLink(c.env.DB, code, c.var.user!.id);
  if (!link) return c.json(notFound, 404);

  const db = c.env.DB;
  const keys = Object.keys(breakdowns) as (keyof typeof breakdowns)[];
  const res = await db.batch([
    db.prepare("SELECT COUNT(*) total, COUNT(DISTINCT ip_hash) uniq, MAX(at) last FROM clicks WHERE code = ?").bind(code),
    db
      .prepare("SELECT CAST(strftime('%H', at, 'unixepoch') AS INTEGER) k, COUNT(*) n FROM clicks WHERE code = ? GROUP BY k")
      .bind(code),
    ...keys.map((k) =>
      db.prepare(`SELECT ${breakdowns[k]} k, COUNT(*) n FROM clicks WHERE code = ? AND ${breakdowns[k]} IS NOT NULL GROUP BY k`).bind(code),
    ),
  ]);
  const toMap = (rows: unknown[]) => Object.fromEntries((rows as { k: string | number; n: number }[]).map((r) => [String(r.k), r.n]));
  const t = res[0].results[0] as { total: number; uniq: number; last: number | null };

  return c.json({
    success: true,
    data: {
      shortCode: code,
      totalClicks: t.total,
      uniqueClicks: t.uniq,
      lastClickAt: t.last == null ? null : new Date(t.last * 1000).toISOString(),
      createdAt: new Date(link.created_at * 1000).toISOString(),
      ...Object.fromEntries(keys.map((k, i) => [k, toMap(res[i + 2].results)])),
      clicksByHour: toMap(res[1].results),
    },
  });
});
