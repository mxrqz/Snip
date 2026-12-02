import { expect, test } from "bun:test";
import { verifyPassword } from "../apps/api/src/crypto";
import { buildSeedSql, type Snapshot } from "./migrate-lib";

const snap: Snapshot = {
  clerkUsers: [
    { id: "user_a", email: "ana@example.com", name: "Ana Souza" },
    { id: "user_b", email: "bob@example.com", name: "" },
  ],
  links: [
    { userId: "user_a", code: "abc12", url: "https://x.com/it's", password: "s3cret", expiresAt: 1800000000, clicks: 2, createdAt: 1700000000, lastClickAt: 1700000100 },
    { userId: null, code: "pub01", url: "https://pub.com", password: null, expiresAt: null, clicks: 0, createdAt: 1700000200, lastClickAt: null },
    { userId: "user_a", code: "pub01", url: "https://dup-of-public.com", password: null, expiresAt: null, clicks: 0, createdAt: 1, lastClickAt: null },
    { userId: "user_b", code: "abc12", url: "https://dup-of-user.com", password: null, expiresAt: null, clicks: 0, createdAt: 1, lastClickAt: null },
    { userId: "user_a", code: "xss01", url: "javascript:alert(1)", password: null, expiresAt: null, clicks: 1, createdAt: 1, lastClickAt: null },
    { userId: "user_gone", code: "orph1", url: "https://o.com", password: null, expiresAt: null, clicks: 0, createdAt: 1, lastClickAt: null },
  ],
  clicks: [
    { userId: "user_a", code: "abc12", at: 1700000050, ip: "203.0.113.77", referer: "https://t.co", country: "BR", region: "SP", city: "Sampa", device: "mobile", browser: "Chrome", os: "Android", utmSource: "tw", utmMedium: null, utmCampaign: null },
    { userId: "user_b", code: "abc12", at: 1700000070, ip: "198.51.100.9", referer: null, country: null, region: null, city: null, device: null, browser: null, os: null, utmSource: null, utmMedium: null, utmCampaign: null },
    { userId: "user_a", code: "xss01", at: 1700000080, ip: null, referer: null, country: null, region: null, city: null, device: null, browser: null, os: null, utmSource: null, utmMedium: null, utmCampaign: null },
  ],
  newsletter: [
    { email: "n@example.com", source: "landing-page", at: 1700000300 },
    { email: "n@example.com", source: "landing-page", at: 1700000301 },
  ],
};

test("buildSeedSql", async () => {
  const { sql, counts } = await buildSeedSql(snap, { ipSalt: "salt" });
  expect(counts).toEqual({ user: 2, links: 2, clicks: 1, newsletter: 1, skippedLinks: 1, duplicateCodes: 2, invalidUrls: 1 });
  expect(sql).toContain("'ana@example.com', 1");
  expect(sql).toContain("'Ana Souza'");
  expect(sql).toContain("'bob'"); // name fallback = email local-part
  expect(sql).toContain("'https://x.com/it''s'"); // escaped quote
  expect(sql).not.toContain("203.0.113.77");
  expect(sql).toMatch(/'[0-9a-f]{64}'/);
  expect(sql).not.toContain("s3cret");
  expect(sql).toContain("1800000000");
  expect(sql).not.toContain("orph1");
  expect(sql).not.toContain("javascript:");
  expect(sql).not.toContain("xss01"); // link and its clicks dropped
  expect(sql).not.toContain("dup-of"); // public wins over user, first user wins over later
  expect(sql).not.toContain("198.51.100.9"); // click of skipped duplicate dropped
  // user_id mapping: abc12 -> a fresh id that exists in user insert; pub01 -> NULL
  const uid = sql.match(/INSERT INTO "user".*?VALUES \('([^']+)', 'Ana Souza'/)![1];
  expect(uid).not.toBe("user_a");
  expect(sql).toMatch(new RegExp(`'abc12', '[^\\n]*?', '${uid}',`));
  expect(sql).toMatch(/'pub01', 'https:\/\/pub.com\/', NULL, NULL, NULL/);
  const hash = sql.match(/'(pbkdf2\$100000\$[^']+)'/)![1];
  expect(await verifyPassword("s3cret", hash)).toBe(true);
  expect(await verifyPassword("nope", hash)).toBe(false);
});
