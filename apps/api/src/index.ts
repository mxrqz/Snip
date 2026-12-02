import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { createAuth } from "./auth";

type Auth = ReturnType<typeof createAuth>;
type User = Auth["$Infer"]["Session"]["user"];

const app = new Hono<{ Bindings: Env; Variables: { user: User | null } }>();

app.use("/api/*", async (c, next) => {
  const session = await createAuth(c.env).api.getSession({ headers: c.req.raw.headers });
  c.set("user", session?.user ?? null);
  await next();
});

export const requireUser = createMiddleware<{ Variables: { user: User | null } }>(
  async (c, next) => {
    if (!c.var.user) return c.json({ success: false, error: "Não autenticado" }, 401);
    await next();
  },
);

const routes = app
  .get("/api/health", (c) => c.json({ ok: true }))
  .on(["GET", "POST"], "/api/auth/*", (c) => createAuth(c.env).handler(c.req.raw))
  // stub, Task 4 substitui
  .get("/api/dashboard/stats", requireUser, (c) =>
    c.json({ success: true, data: { totalLinks: 0, totalClicks: 0, todayClicks: 0 } }),
  );

export default app;
export type AppType = typeof routes;
