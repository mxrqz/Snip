import { Hono } from "hono";
import { createAuth } from "./auth";
import { analyticsRoutes } from "./analytics";
import { dashboardRoutes } from "./dashboard";
import { linkRoutes } from "./links";
import { session, type AppEnv } from "./session";

const app = new Hono<AppEnv>();

app.use("/api/*", session);

const routes = app
  .get("/api/health", (c) => c.json({ ok: true }))
  .on(["GET", "POST"], "/api/auth/*", (c) => createAuth(c.env).handler(c.req.raw))
  .route("/api", linkRoutes)
  .route("/api", dashboardRoutes)
  .route("/api", analyticsRoutes);

export default app;
export type AppType = typeof routes;
