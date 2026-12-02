import { Hono } from "hono";

// ponytail: placeholder, Task 2 troca pelo tipo do Better Auth
type User = { id: string; email: string; name: string };

const app = new Hono<{ Bindings: Env; Variables: { user: User | null } }>().get(
  "/api/health",
  (c) => c.json({ ok: true }),
);

export default app;
export type AppType = typeof app;
