import { exports } from "cloudflare:workers";
import { expect, it } from "vitest";

it("GET /api/nope -> 404 JSON", async () => {
  const res = await exports.default.fetch("http://x/api/nope");
  expect(res.status).toBe(404);
  expect(await res.json()).toEqual({ success: false, error: "Not found" });
});

it("GET /api/health", async () => {
  const res = await exports.default.fetch("http://x/api/health");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ok: true });
});
