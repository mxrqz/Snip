import { Hono } from "hono";
import { nanoid } from "nanoid";
import { hashPassword } from "./crypto";
import { requireUser, type AppEnv } from "./session";

export const normalizeUrl = (raw: string): string | null => {
  const t = raw.replace(/^[\s​-‍﻿]+|[\s​-‍﻿]+$/g, "");
  if (!t) return null;
  // sem esquema -> https://; qualquer outro esquema (javascript:, data:, ftp:) cai no check de protocolo
  const withScheme = /^[a-z][a-z0-9+.-]*:(\/\/|[^0-9])/i.test(t) ? t : `https://${t}`;
  try {
    const u = new URL(withScheme);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (!u.hostname.includes(".") || u.hostname.length < 3) return null;
    return u.toString();
  } catch {
    return null;
  }
};

export const createLink = async (
  db: D1Database,
  opts: { url: string; userId: string | null; password?: string; expiresAt?: number },
): Promise<{ code: string }> => {
  const hash = opts.password ? await hashPassword(opts.password) : null;
  for (let i = 0; ; i++) {
    const code = nanoid(5);
    try {
      await db
        .prepare("INSERT INTO links (code, url, user_id, password_hash, expires_at) VALUES (?, ?, ?, ?, ?)")
        .bind(code, opts.url, opts.userId, hash, opts.expiresAt ?? null)
        .run();
      return { code };
    } catch (e) {
      // colisão de PK: tenta de novo, no máximo 3 vezes
      if (i >= 2 || !String(e).includes("UNIQUE")) throw e;
    }
  }
};

const body = async (req: Request) => {
  const b = await req.json().catch(() => null);
  return b && typeof b === "object" ? (b as Record<string, unknown>) : {};
};

export const linkRoutes = new Hono<AppEnv>()
  .post("/encurtar", requireUser, async (c) => {
    const b = await body(c.req.raw);
    if (typeof b.url !== "string" || !b.url) return c.json({ success: false, error: "URL é obrigatória" }, 400);
    const url = normalizeUrl(b.url);
    if (!url) return c.json({ success: false, error: "URL fornecida não é válida" }, 400);

    let expiresAt: number | undefined;
    if (b.expiresAt) {
      const ms = Date.parse(String(b.expiresAt));
      if (Number.isNaN(ms) || ms <= Date.now()) return c.json({ success: false, error: "Data de expiração inválida" }, 400);
      expiresAt = Math.floor(ms / 1000);
    }
    const password = typeof b.password === "string" && b.password ? b.password : undefined;

    const userId = c.var.user!.id;
    const { code } = await createLink(c.env.DB, { url, userId, password, expiresAt });
    return c.json(
      {
        success: true,
        data: {
          shortCode: code,
          originalUrl: url,
          shortUrl: `${c.env.BASE_URL}/${code}`,
          analyticsUrl: `${c.env.BASE_URL}/analytics/${code}`,
          userId,
          createdAt: new Date().toISOString(),
          expiresAt: expiresAt ? new Date(expiresAt * 1000).toISOString() : null,
          password: null, // nunca devolve o hash
          clicks: 0,
        },
      },
      201,
    );
  })
  .post("/public/encurtar", async (c) => {
    const b = await body(c.req.raw);
    if (typeof b.url !== "string" || !b.url) return c.json({ success: false, error: "URL é obrigatória" }, 400);
    const url = normalizeUrl(b.url);
    if (!url) return c.json({ success: false, error: "URL inválida" }, 400);

    const { code } = await createLink(c.env.DB, { url, userId: null });
    return c.json(
      {
        success: true,
        data: {
          shortCode: code,
          originalUrl: url,
          shortUrl: `${c.env.BASE_URL}/${code}`,
          createdAt: new Date().toISOString(),
          clicks: 0,
        },
      },
      201,
    );
  });
