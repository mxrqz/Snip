import { Hono } from "hono";
import { createAuth } from "./auth";
import { linkRoutes } from "./links";
import { requireUser, session, type AppEnv } from "./session";

const app = new Hono<AppEnv>();

app.use("/api/*", session);

const routes = app
  .get("/api/health", (c) => c.json({ ok: true }))
  .on(["GET", "POST"], "/api/auth/*", (c) => createAuth(c.env).handler(c.req.raw))
  .route("/api", linkRoutes)
  // stub, Task 4 substitui
  .get("/api/dashboard/stats", requireUser, (c) =>
    c.json({ success: true, data: { totalLinks: 0, totalClicks: 0, todayClicks: 0 } }),
  );

export default app;
export type AppType = typeof routes;
