import { Hono } from "hono";
import { createAuth } from "./auth";
import { analyticsRoutes } from "./analytics";
import { dashboardRoutes } from "./dashboard";
import { linkRoutes } from "./links";
import { newsletterRoutes } from "./newsletter";
import { redirectCode, redirectRoutes } from "./redirect";
import { session, type AppEnv } from "./session";

const app = new Hono<AppEnv>();

app.use("/api/*", session);

const routes = app
  .get("/api/health", (c) => c.json({ ok: true }))
  .on(["GET", "POST"], "/api/auth/*", (c) => createAuth(c.env).handler(c.req.raw))
  .route("/api", linkRoutes)
  .route("/api", dashboardRoutes)
  .route("/api", analyticsRoutes)
  .route("/api", newsletterRoutes)
  .route("/api", redirectRoutes);

app.all("/api/*", (c) => c.json({ success: false, error: "Not found" }, 404));
app.route("/", redirectCode);
app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
export type AppType = typeof routes;
