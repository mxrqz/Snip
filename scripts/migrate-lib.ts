import { hashPassword, sha256Hex } from "../apps/api/src/crypto";
import { normalizeUrl } from "../apps/api/src/links";

// Plain-JSON snapshot of the old Firestore + Clerk data. Timestamps are unix seconds.
export type Snapshot = {
  clerkUsers: { id: string; email: string; name: string }[];
  links: {
    userId: string | null; // Clerk id; null = publicLinks
    code: string; url: string; password: string | null;
    expiresAt: number | null; clicks: number; createdAt: number | null; lastClickAt: number | null;
  }[];
  clicks: {
    userId: string; // Clerk id of the owner (events live under users/{uid}/analytics)
    code: string; at: number | null; ip: string | null; referer: string | null;
    country: string | null; region: string | null; city: string | null;
    device: string | null; browser: string | null; os: string | null;
    utmSource: string | null; utmMedium: string | null; utmCampaign: string | null;
  }[];
  newsletter: { email: string; source: string | null; at: number | null }[];
};

// Always a quoted/escaped literal or NULL, never raw interpolation.
const q = (v: string | number | null | undefined) =>
  v == null ? "NULL" : typeof v === "number" ? String(Math.trunc(v)) : `'${v.replaceAll("'", "''")}'`;

export const buildSeedSql = async (snap: Snapshot, opts: { ipSalt: string }) => {
  const out: string[] = [];
  const now = q(new Date().toISOString());
  const idOf = new Map<string, string>();
  const emails = new Set<string>();

  for (const u of snap.clerkUsers) {
    const email = u.email.trim().toLowerCase();
    if (!email || emails.has(email)) continue;
    emails.add(email);
    const id = crypto.randomUUID();
    idOf.set(u.id, id);
    const name = u.name.trim() || email.split("@")[0];
    out.push(`INSERT INTO "user" ("id","name","email","emailVerified","createdAt","updatedAt") VALUES (${q(id)}, ${q(name)}, ${q(email)}, 1, ${now}, ${now});`);
  }

  const owner = new Map<string, string | null>(); // code -> winning owner
  let skippedLinks = 0, duplicateCodes = 0, invalidUrls = 0;
  // old redirect precedence: publicLinks first, then user links in listing order
  for (const l of [...snap.links.filter((l) => l.userId === null), ...snap.links.filter((l) => l.userId !== null)]) {
    if (l.userId !== null && !idOf.has(l.userId)) { skippedLinks++; continue; } // owner not in Clerk
    if (owner.has(l.code)) { duplicateCodes++; continue; }
    const url = normalizeUrl(l.url); // trust boundary: seed data could carry javascript: etc.
    if (!url) { invalidUrls++; continue; }
    owner.set(l.code, l.userId);
    const pw = l.password ? await hashPassword(l.password) : null;
    out.push(`INSERT INTO links (code,url,user_id,password_hash,expires_at,clicks,last_click_at,created_at) VALUES (${q(l.code)}, ${q(url)}, ${q(l.userId && idOf.get(l.userId))}, ${q(pw)}, ${q(l.expiresAt)}, ${q(l.clicks ?? 0)}, ${q(l.lastClickAt)}, ${q(l.createdAt ?? Math.floor(Date.now() / 1000))});`);
  }

  let clicks = 0;
  for (const c of snap.clicks) {
    if (owner.get(c.code) !== c.userId) continue; // orphan, or event of a skipped duplicate
    clicks++;
    const h = c.ip ? await sha256Hex(c.ip + opts.ipSalt) : null;
    out.push(`INSERT INTO clicks (code,at,ip_hash,country,region,city,device,browser,os,referer,utm_source,utm_medium,utm_campaign) VALUES (${q(c.code)}, ${q(c.at ?? Math.floor(Date.now() / 1000))}, ${q(h)}, ${q(c.country)}, ${q(c.region)}, ${q(c.city)}, ${q(c.device)}, ${q(c.browser)}, ${q(c.os)}, ${q(c.referer)}, ${q(c.utmSource)}, ${q(c.utmMedium)}, ${q(c.utmCampaign)});`);
  }

  const subs = new Set<string>();
  for (const n of snap.newsletter) {
    const email = n.email.trim().toLowerCase();
    if (subs.has(email)) continue;
    subs.add(email);
    out.push(`INSERT INTO newsletter (email,source,created_at) VALUES (${q(email)}, ${q(n.source)}, ${q(n.at ?? Math.floor(Date.now() / 1000))});`);
  }

  return {
    sql: out.join("\n") + "\n",
    counts: { user: idOf.size, links: owner.size, clicks, newsletter: subs.size, skippedLinks, duplicateCodes, invalidUrls },
  };
};
