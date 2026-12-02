import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { fetch, signUp } from "./helpers";

const get = (path: string, cookie: string) => fetch(path, { headers: { cookie } });

const userId = async (email: string) =>
  (await env.DB.prepare("SELECT id FROM user WHERE email = ?").bind(email).first<{ id: string }>())!.id;

const seedLink = (code: string, uid: string, createdAt = 1000) =>
  env.DB.prepare("INSERT INTO links (code, url, user_id, created_at, password_hash) VALUES (?, 'https://a.com', ?, ?, 'h')")
    .bind(code, uid, createdAt)
    .run();

const seedClick = (code: string, at: number, ip: string, country = "BR") =>
  env.DB.prepare("INSERT INTO clicks (code, at, ip_hash, country, device) VALUES (?, ?, ?, ?, 'mobile')")
    .bind(code, at, ip, country)
    .run();

it("analytics: uniqueClicks distinto de totalClicks, breakdowns e peakHours", async () => {
  const { cookie } = await signUp("an-a@x.com");
  await seedLink("anl01", await userId("an-a@x.com"));
  const t = Date.UTC(2026, 0, 1, 14, 5) / 1000;
  await seedClick("anl01", t, "ip1");
  await seedClick("anl01", t, "ip1", "US");
  await seedClick("anl01", t, "ip2");
  const res = await get("/api/analytics/anl01", cookie);
  expect(res.status).toBe(200);
  const { data } = (await res.json()) as any;
  expect(data.totalClicks).toBe(3);
  expect(data.uniqueClicks).toBe(2);
  expect(data.countries).toEqual({ BR: 2, US: 1 });
  expect(data.devices).toEqual({ mobile: 3 });
  expect(data.clicksByHour).toEqual({ "14": 3 });
  expect(data.lastClickAt).toBe(new Date(t * 1000).toISOString());
});

it("outro usuário ou inexistente: 404 igual, sem vazar", async () => {
  await signUp("own-a@x.com");
  const b = await signUp("own-b@x.com");
  await seedLink("own01", await userId("own-a@x.com"));
  for (const p of ["/api/analytics/own01", "/api/dashboard/links/own01", "/api/analytics/nope1", "/api/dashboard/links/nope1"]) {
    const res = await get(p, b.cookie);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ success: false, error: "Link não encontrado" });
  }
});

it("links: paginação, sem hash, e stats", async () => {
  const { cookie } = await signUp("pg-a@x.com");
  const uid = await userId("pg-a@x.com");
  for (const [i, c] of ["pg001", "pg002", "pg003"].entries()) await seedLink(c, uid, 1000 + i);
  await seedClick("pg001", Math.floor(Date.now() / 1000), "ip1");
  await seedClick("pg002", 1000, "ip1");
  await env.DB.prepare("UPDATE links SET clicks = 1 WHERE code IN ('pg001','pg002')").run();

  const res = await get("/api/dashboard/links?page=1&limit=2", cookie);
  const { data } = (await res.json()) as any;
  expect(data.hasMore).toBe(true);
  expect(data.totalCount).toBe(3);
  expect(data.links.map((l: any) => l.shortCode)).toEqual(["pg003", "pg002"]);
  expect(JSON.stringify(data)).not.toContain("password_hash");
  expect(data.links[0]).not.toHaveProperty("password");
  expect(data.links[0]).toMatchObject({ originalUrl: "https://a.com", shortUrl: `${env.BASE_URL}/pg003`, hasPassword: true });
  const p2 = (await (await get("/api/dashboard/links?page=2&limit=2", cookie)).json()) as any;
  expect(p2.data.hasMore).toBe(false);

  const s = (await (await get("/api/dashboard/stats", cookie)).json()) as any;
  expect(s.data).toEqual({ totalLinks: 3, totalClicks: 2, todayClicks: 1 });
});

it("sem sessão: 401; paginação inválida: 400", async () => {
  expect((await fetch("/api/analytics/x")).status).toBe(401);
  const { cookie } = await signUp("bad-a@x.com");
  expect((await get("/api/dashboard/links?limit=0", cookie)).status).toBe(400);
});
