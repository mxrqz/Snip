import { createMiddleware } from "hono/factory";
import { createAuth } from "./auth";

type User = ReturnType<typeof createAuth>["$Infer"]["Session"]["user"];
export type AppEnv = { Bindings: Env; Variables: { user: User | null } };

export const session = createMiddleware<AppEnv>(async (c, next) => {
  const { path } = c.req;
  if (path.startsWith("/api/auth/") || path === "/api/health") return next();
  const s = await createAuth(c.env).api.getSession({ headers: c.req.raw.headers });
  c.set("user", s?.user ?? null);
  await next();
});

export const requireUser = createMiddleware<AppEnv>(async (c, next) => {
  if (!c.var.user) return c.json({ success: false, error: "Não autenticado" }, 401);
  await next();
});
