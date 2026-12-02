// One-off: Firestore + Clerk -> scripts/out/seed.sql.
// Env: FIREBASE_SERVICE_ACCOUNT_KEY (JSON string or path), CLERK_SECRET_KEY, IP_SALT (same as the Worker's).
// Flags: --from-json <file> (skip fetch), --dump-json <file> (save snapshot).
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore, type Timestamp } from "firebase-admin/firestore";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { buildSeedSql, type Snapshot } from "./migrate-lib";

const arg = (f: string) => process.argv[process.argv.indexOf(f) + 1];
const has = (f: string) => process.argv.includes(f);
const env = (k: string) => process.env[k] ?? (console.error(`missing ${k}`), process.exit(1));
const secs = (t?: Timestamp | null) => t?.seconds ?? null;
const str = (v: unknown) => (typeof v === "string" && v ? v : null);

const fetchSnapshot = async (): Promise<Snapshot> => {
  const key = env("FIREBASE_SERVICE_ACCOUNT_KEY");
  initializeApp({ credential: cert(JSON.parse(key.trim().startsWith("{") ? key : readFileSync(key, "utf8"))) });
  const db = getFirestore();
  const snap: Snapshot = { clerkUsers: [], links: [], clicks: [], newsletter: [] };

  for (let offset = 0; ; offset += 500) {
    const res = await fetch(`https://api.clerk.com/v1/users?limit=500&offset=${offset}`, {
      headers: { Authorization: `Bearer ${env("CLERK_SECRET_KEY")}` },
    });
    if (!res.ok) throw new Error(`Clerk ${res.status}: ${await res.text()}`);
    const page = (await res.json()) as any[];
    for (const u of page) {
      const email = u.email_addresses?.find((e: any) => e.id === u.primary_email_address_id)?.email_address;
      if (!email) console.warn(`clerk user ${u.id} has no primary email, dropped`);
      else snap.clerkUsers.push({ id: u.id, email, name: [u.first_name, u.last_name].filter(Boolean).join(" ") });
    }
    if (page.length < 500) break;
  }

  const addLink = (userId: string | null, d: any) =>
    snap.links.push({ userId, code: d.shortCode, url: d.originalUrl, password: str(d.password), expiresAt: secs(d.expiresAt), clicks: d.clicks ?? 0, createdAt: secs(d.createdAt), lastClickAt: secs(d.lastClickAt) });

  for (const d of (await db.collection("publicLinks").get()).docs) addLink(null, { shortCode: d.id, ...d.data() });

  // listDocuments: user docs may not exist themselves, only their subcollections
  for (const u of await db.collection("users").listDocuments()) {
    for (const d of (await u.collection("links").get()).docs) addLink(u.id, { shortCode: d.id, ...d.data() });
    for (const a of await u.collection("analytics").listDocuments()) {
      for (const d of (await a.collection("clicks").get()).docs) {
        const c = d.data();
        snap.clicks.push({ userId: u.id, code: str(c.shortCode) ?? a.id, at: secs(c.timestamp), ip: str(c.ip), referer: str(c.referer), country: str(c.country), region: str(c.region), city: str(c.city), device: str(c.device?.type), browser: str(c.browser?.name), os: str(c.os?.name), utmSource: str(c.utmSource), utmMedium: str(c.utmMedium), utmCampaign: str(c.utmCampaign) });
      }
    }
  }

  for (const d of (await db.collection("newsletter").get()).docs) {
    const n = d.data();
    if (n.active !== false && str(n.email)) snap.newsletter.push({ email: n.email, source: str(n.source), at: secs(n.subscribedAt) });
  }
  return snap;
};

const snap: Snapshot = has("--from-json") ? JSON.parse(readFileSync(arg("--from-json"), "utf8")) : await fetchSnapshot();
if (has("--dump-json")) writeFileSync(arg("--dump-json"), JSON.stringify(snap));

const { sql, counts } = await buildSeedSql(snap, { ipSalt: env("IP_SALT") });
mkdirSync("scripts/out", { recursive: true });
writeFileSync("scripts/out/seed.sql", sql);
console.log("source:", { clerkUsers: snap.clerkUsers.length, links: snap.links.length, clicks: snap.clicks.length, newsletter: snap.newsletter.length });
console.log("seeded:", counts);
