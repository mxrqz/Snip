# Snip → Monorepo Cloudflare (Vite SPA + Hono + D1 + Better Auth) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tirar o Snip do Next.js/Vercel/Firestore/Clerk e rodar num Worker da Cloudflare: SPA Vite + API Hono + D1 + Better Auth, num monorepo com Bun workspaces.

**Architecture:** Um Worker só (`apps/api`) que serve a API Hono, o redirect `/:code` e os assets estáticos do SPA (`apps/web/dist`), tudo na mesma origem. Assim os cookies do Better Auth funcionam sem CORS e os `fetch('/api/...')` do front continuam iguais. O D1 guarda links, cliques, newsletter e as tabelas do Better Auth. Os analytics são calculados com SQL na hora da consulta, sem agregados pré-computados.

**Tech Stack:** Bun workspaces, Vite + React 19 + react-router 7, Hono, Cloudflare Workers + D1 + Static Assets, Better Auth (D1 nativo), Resend, Vitest + `@cloudflare/vitest-pool-workers`.

**Spec:** Esta conversa e os relatórios dos agentes de backend, frontend e infra (2026-12-02). Decisões do usuário: monorepo, SPA Vite, API Hono, D1 e Better Auth no lugar do Clerk.

## Global Constraints

- Gerenciador: **bun**. Fica um lockfile só, `bun.lock` na raiz. Apagar `package-lock.json`.
- Layout: `apps/web` (SPA), `apps/api` (Worker). Não criar `packages/`: os tipos chegam ao front via `import type { AppType } from "api"` (Hono RPC).
- Worker: `compatibility_flags: ["nodejs_compat"]`, `compatibility_date` = data da execução.
- Paths e formatos de resposta da API **iguais aos atuais**: `/api/encurtar`, `/api/public/encurtar`, `/api/dashboard/stats`, `/api/dashboard/links`, `/api/dashboard/links/:code`, `/api/analytics/:code`, `/api/verify-password`, `/api/newsletter/subscribe`. O formato `{ success, data, error }` continua o mesmo. Isso deixa o front quase intacto.
- Auth: Better Auth em `/api/auth/*`, com email+senha e Google. *(Default escolhido; confirmar.)*
- Senha de link: sempre com hash PBKDF2-SHA256 (WebCrypto, 100k iterações, salt de 16 bytes), formato `pbkdf2$<iter>$<saltB64>$<hashB64>`. Nunca em texto puro, nunca em query string.
- IP: nunca gravar cru. Gravar `ip_hash = SHA-256(ip + IP_SALT)` em hex.
- Short code: `nanoid(5)` gerado **a cada chamada**. O código atual gera um só no load do módulo, e isso é um bug. Em colisão de PK, tentar até 3 vezes.
- Secrets: `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `RESEND_API_KEY`, `RESEND_AUDIENCE_ID`, `IP_SALT`. Var pública: `BASE_URL`.

## Review Focus

1. **Short code que bate com rota do SPA** (`/login`, `/dashboard`, `/analytics/x`): o Worker tem que servir o SPA, não dar 404 nem redirecionar. Teste na Task 5.
2. **Link expirado ou com senha acessado direto:** expirado vai para `/expired` (página do SPA); com senha vai para `/protected/:code` e nunca vaza a URL de destino. Teste na Task 5.
3. **Usuário A pedindo analytics ou detalhe do link do usuário B:** responde 404, sem vazar se o link existe. Teste na Task 4.
4. **URL de destino maliciosa** (`javascript:`, `data:`, host sem ponto): rejeitar com 400 ao criar. Teste na Task 3.
5. **Usuário migrado do Clerk:** entra com Google pelo mesmo email, ou usa "esqueci a senha", e vê os links antigos. Teste na Task 7.

---

### Task 1: Monorepo + esqueleto do Worker

**Files:**
- Move: tudo do app atual para `apps/web/` via `git mv` (src, public, configs, `components.json`, `tsconfig.json`, `eslint.config.mjs`, `postcss.config.mjs`, `next.config.ts`)
- Create: `package.json` (raiz), `apps/api/package.json`, `apps/api/wrangler.jsonc`, `apps/api/src/index.ts`, `apps/api/vitest.config.ts`, `apps/api/test/health.test.ts`
- Delete: `package-lock.json`
- Modify: `.github/workflows/update-case-study-images.yml` (paths para `apps/web/...`), `.gitignore` (`.wrangler/`, `dist/`, `.dev.vars`)

**Interfaces:**
- Produces: `apps/api/src/index.ts` exporta `default app` (Hono) e `type AppType = typeof app`. O Hono é tipado como `Hono<{ Bindings: Env; Variables: { user: User | null } }>`, com `Env` vindo de `wrangler types`.

- [ ] **Step 1:** Raiz `package.json`: `{"private":true,"workspaces":["apps/*"],"scripts":{"dev":"bun --filter '*' dev","test":"bun --filter api test","deploy":"bun --filter web build && bun --filter api deploy"}}`. `git mv` do app para `apps/web`, `rm package-lock.json`, `bun install`. Rodar `bun --filter web build`: o Next ainda deve buildar.
- [ ] **Step 2:** `wrangler.jsonc` com `name: "snip"`, `main: "src/index.ts"`, binding D1 `DB` (`bunx wrangler d1 create snip`) e `migrations_dir: "migrations"`. Rodar `bunx wrangler types`.
- [ ] **Step 3: Teste falhando** `test/health.test.ts`: `SELF.fetch("http://x/api/health")` → status 200, body `{ ok: true }`.
- [ ] **Step 4:** Implementar `GET /api/health` e rodar `bun --filter api test`: PASS.
- [ ] **Step 5:** Commit `chore: monorepo com bun workspaces e worker hono`.

### Task 2: Schema D1 + Better Auth

**Files:**
- Create: `apps/api/migrations/0001_auth.sql` (gerado pelo CLI do Better Auth), `apps/api/migrations/0002_app.sql`, `apps/api/src/auth.ts`, `apps/api/test/setup.ts`, `apps/api/test/auth.test.ts`
- Modify: `apps/api/src/index.ts`

**Interfaces:**
- Produces: `createAuth(env: Env): ReturnType<typeof betterAuth>`, criada por request porque o env vem do binding. Middleware em `index.ts` que define `c.var.user` (ou `null`) via `auth.api.getSession({ headers })`. Helper `requireUser` que devolve 401 `{ success:false, error:"Não autenticado" }`.
- Produces: tabelas (SQL em `0002_app.sql`):

```sql
CREATE TABLE links (
  code TEXT PRIMARY KEY,
  url TEXT NOT NULL,
  user_id TEXT REFERENCES user(id) ON DELETE CASCADE, -- NULL = link público
  password_hash TEXT,
  expires_at INTEGER,            -- unix seconds
  clicks INTEGER NOT NULL DEFAULT 0,
  last_click_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX links_user ON links(user_id, created_at DESC);
CREATE TABLE clicks (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL REFERENCES links(code) ON DELETE CASCADE,
  at INTEGER NOT NULL DEFAULT (unixepoch()),
  ip_hash TEXT, country TEXT, region TEXT, city TEXT,
  device TEXT, browser TEXT, os TEXT, referer TEXT,
  utm_source TEXT, utm_medium TEXT, utm_campaign TEXT
);
CREATE INDEX clicks_code_at ON clicks(code, at);
CREATE TABLE newsletter (
  email TEXT PRIMARY KEY, source TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
```

- [ ] **Step 1:** `auth.ts`: `betterAuth({ database: env.DB, secret: env.BETTER_AUTH_SECRET, baseURL: env.BASE_URL, emailAndPassword: { enabled: true, sendResetPassword }, socialProviders: { google }, account: { accountLinking: { enabled: true, trustedProviders: ["google"] } } })`. O `sendResetPassword` manda o email pelo Resend. Gerar `0001_auth.sql` com `bunx @better-auth/cli generate`, salvando o SQL nas migrations.
- [ ] **Step 2:** `test/setup.ts` aplica as migrations com `applyD1Migrations(env.DB, env.TEST_MIGRATIONS)`, seguindo o padrão do vitest-pool-workers.
- [ ] **Step 3: Testes falhando** em `auth.test.ts`:
  - signup em `POST /api/auth/sign-up/email` → 200 e cookie `set-cookie` presente;
  - `GET /api/dashboard/stats` sem cookie → 401;
  - com o cookie → diferente de 401.
- [ ] **Step 4:** Montar `app.on(["GET","POST"], "/api/auth/*", c => createAuth(c.env).handler(c.req.raw))`, o middleware de sessão e um stub de `/api/dashboard/stats`. Testes: PASS.
- [ ] **Step 5:** Commit `feat(api): d1 schema e better auth`.

### Task 3: Criação de links (autenticado e público)

**Files:**
- Create: `apps/api/src/links.ts`, `apps/api/src/crypto.ts`, `apps/api/test/links.test.ts`
- Modify: `apps/api/src/index.ts`

**Interfaces:**
- Produces `crypto.ts`:
  - `hashPassword(pw: string): Promise<string>`
  - `verifyPassword(pw: string, stored: string): Promise<boolean>` (comparação em tempo constante)
  - `sha256Hex(s: string): Promise<string>`
- Produces `links.ts`:
  - `normalizeUrl(raw: string): string | null` (porta `validateAndNormalizeUrl` de `dashboardService.ts`; só aceita `http:`/`https:`)
  - `createLink(db: D1Database, opts: { url: string; userId: string | null; password?: string; expiresAt?: number }): Promise<{ code: string }>`
- Rotas: `POST /api/encurtar` (requireUser) e `POST /api/public/encurtar`, com a mesma request e response de hoje (ver `apps/web/src/app/api/encurtar/route.ts`). `shortUrl = ${BASE_URL}/${code}`.

- [ ] **Step 1: Testes falhando:**
  - `hashPassword("abc")` → `verifyPassword("abc", h) === true` e `verifyPassword("x", h) === false`;
  - criar 50 links públicos → 50 codes distintos, todos com 5 caracteres;
  - `url: "javascript:alert(1)"` → 400;
  - `url: "localhost"` → 400;
  - `url: "exemplo.com"` → grava `https://exemplo.com/`;
  - link com senha → coluna `password_hash` começa com `pbkdf2$`.
- [ ] **Step 2:** Implementar. Testes: PASS.
- [ ] **Step 3:** Commit `feat(api): criação de links com hash de senha`.

### Task 4: Dashboard + analytics (leitura)

**Files:**
- Create: `apps/api/src/dashboard.ts`, `apps/api/src/analytics.ts`, `apps/api/test/dashboard.test.ts`

**Interfaces:**
- Rotas, todas com requireUser e todas filtrando por `user_id = c.var.user.id`. Link de outro usuário → 404.
  - `GET /api/dashboard/stats` → `{ totalLinks, totalClicks, todayClicks }`. `todayClicks` vem de `clicks.at >= início do dia UTC`, o que corrige a lógica atual.
  - `GET /api/dashboard/links?page&limit` → mesmo formato de `PaginatedLinks`.
  - `GET /api/dashboard/links/:code`.
  - `GET /api/analytics/:code` → mesmo JSON que a rota atual devolve (`apps/web/src/app/api/analytics/[shortCode]/route.ts`). Calcular com `GROUP BY` sobre `clicks`: `uniqueClicks = COUNT(DISTINCT ip_hash)`, `peakHours` por `strftime('%H', at, 'unixepoch')`, e breakdowns de country, city, device, browser, os, referer e utm.

- [ ] **Step 1: Testes falhando** (seed via `env.DB`):
  - 3 cliques, 2 com o mesmo `ip_hash` → `uniqueClicks === 2`, `totalClicks === 3`;
  - usuário B em `GET /api/analytics/<code de A>` → 404;
  - paginação com `limit=2` e 3 links → `hasMore === true`.
- [ ] **Step 2:** Implementar. Testes: PASS.
- [ ] **Step 3:** Commit `feat(api): dashboard e analytics via sql`.

### Task 5: Redirect, senha, assets do SPA

**Files:**
- Create: `apps/api/src/redirect.ts`, `apps/api/src/clickInfo.ts`, `apps/api/test/redirect.test.ts`
- Modify: `apps/api/wrangler.jsonc`, `apps/api/src/index.ts`

**Interfaces:**
- `wrangler.jsonc`: `assets: { directory: "../web/dist", binding: "ASSETS", not_found_handling: "single-page-application", run_worker_first: true }`.
- `clickInfo(req: Request): Omit<ClickRow, "code" | "at">`, que lê `cf-connecting-ip`, `request.cf.country/region/city`, faz o parse do UA (portar o parser de `analyticsCollector.ts`) e extrai as UTMs.
- `GET /:code`:
  - se `code` ∈ `RESERVED = ["dashboard","login","analytics","protected","expired","api","assets"]` ou não existe em `links` → `c.env.ASSETS.fetch(req)`;
  - se expirado → 302 para `/expired`;
  - se tem senha → 302 para `/protected/:code`;
  - senão → 302 para `url`, com `c.executionCtx.waitUntil(insert click + UPDATE links SET clicks = clicks + 1, last_click_at = unixepoch())` via `db.batch`.
- `POST /api/verify-password` `{ shortCode, password }`:
  - certo → `{ success:true, valid:true, url }` e registra o clique;
  - errado → `{ success:true, valid:false }` e não manda `url`.
- Fallback final: `app.all("*", c => c.env.ASSETS.fetch(c.req.raw))`.

- [ ] **Step 1: Testes falhando:**
  - `/abcde` válido → 302 com `location` = url, e depois `clicks = 1`;
  - `/login` → não é 302 (vem do ASSETS);
  - código inexistente → não é 302;
  - expirado → 302 para `/expired`;
  - com senha → 302 para `/protected/abcde`, sem a url de destino na resposta;
  - `verify-password` errado → sem `url`;
  - `?password=` na query é ignorado.
- [ ] **Step 2:** Implementar. Testes: PASS.
- [ ] **Step 3:** Commit `feat(api): redirect com analytics em waitUntil e fluxo de senha`.

### Task 6: Newsletter

**Files:** Create `apps/api/src/newsletter.ts`, `apps/api/test/newsletter.test.ts`

- [ ] **Step 1: Teste falhando:**
  - `POST /api/newsletter/subscribe` com o mesmo email duas vezes → as duas 200 e uma linha em `newsletter`;
  - email inválido → 400.
  - Mockar o Resend com `fetchMock` do pool-workers.
- [ ] **Step 2:** Implementar: `INSERT OR IGNORE` + `resend.contacts.create({ email, audienceId })`. Testes: PASS. Commit `feat(api): newsletter`.

### Task 7: Front Next → Vite SPA + Better Auth client

**Files:**
- Create: `apps/web/index.html`, `apps/web/vite.config.ts`, `apps/web/src/main.tsx` (rotas), `apps/web/src/lib/auth-client.ts`, `apps/web/src/pages/Login.tsx`, `apps/web/src/pages/Expired.tsx`
- Modify: todas as pages e componentes que importam `next/*` ou `@clerk/*` (12 arquivos com Clerk)
- Delete: `src/app/api/**`, `src/middleware.ts`, `src/app/utils/{database,analyticsAggregator,analyticsCollector,auth}.ts`, `src/app/utils/firebase/**`, `src/app/[shortCode]/page.tsx`, `sitemap.ts`, `next.config.ts`, `next-env.d.ts`; deps `next`, `@clerk/*`, `firebase`, `firebase-admin`, `resend`, `eslint-config-next`
- Move: `public/sitemap.xml` estático, com `BASE_URL` final

**Interfaces:**
- `auth-client.ts`: `export const authClient = createAuthClient()` (de `better-auth/react`, mesma origem, sem baseURL).
- Mapa de substituições:
  - `useAuth`/`useUser` → `authClient.useSession()`;
  - `<SignIn>` → `Login.tsx` (email+senha, botão Google, "esqueci a senha");
  - `<UserButton>`/`SignOutButton` → `authClient.signOut()`;
  - `next/link` → `react-router` `Link`;
  - `useRouter().push` → `useNavigate()`;
  - `useParams` → `react-router`;
  - `next/image` → `<img>`;
  - `next/font` → `@fontsource/saira`;
  - `metadata`/JSON-LD → `index.html`.
- Rotas: `/`, `/login`, `/dashboard`, `/analytics/:shortCode`, `/protected/:shortCode`, `/expired`, `*` → NotFound.
- `/protected/:shortCode` passa a usar o `url` que vem de `verify-password` e faz `location.href = url`.
- `vite.config.ts`: alias `@` → `src`, Tailwind v4 via `@tailwindcss/vite`, proxy `/api` → `http://localhost:8787` no dev.

- [ ] **Step 1:** `bun --filter web build` → `dist/index.html` existe e `grep -r "next/\|@clerk" apps/web/src` não retorna nada.
- [ ] **Step 2:** Smoke manual com `bun run dev`:
  - signup;
  - criar link com senha;
  - abrir `/<code>` → tela de senha → senha errada é recusada, certa redireciona;
  - dashboard mostra 1 clique;
  - analytics abre.
- [ ] **Step 3:** Commit `feat(web): next -> vite spa com better auth`.

### Task 8: Migração de dados Firestore → D1

**Files:** Create `scripts/migrate-firestore.ts` (roda local com Node/Bun, usa `firebase-admin` só como devDependency do script, e a API do Clerk para os emails)

**Interfaces:**
- Entrada: `FIREBASE_SERVICE_ACCOUNT_KEY`, `CLERK_SECRET_KEY`. Saída: `scripts/out/seed.sql`.
- Mapeamento:
  - Clerk user → linha em `user` (`id` novo, `email`, `emailVerified = 1`, sem `account`; entra via Google com account linking ou reset de senha);
  - `users/{uid}/links/*` → `links` com `user_id` mapeado;
  - `publicLinks/*` → `links` com `user_id NULL`;
  - eventos de clique → `clicks`, com o IP convertido em `ip_hash`;
  - senha em texto puro → `hashPassword` (importar de `apps/api/src/crypto.ts`);
  - newsletter → `newsletter`.

- [ ] **Step 1:** Rodar contra o Firestore e aplicar em D1 local (`wrangler d1 execute snip --local --file scripts/out/seed.sql`). Conferir que `SELECT COUNT(*)` de links é igual ao total do Firestore (o script imprime os dois números).
- [ ] **Step 2:** Login com Google usando o email de um usuário migrado → o dashboard mostra os links antigos.
- [ ] **Step 3:** Commit `chore: script de migração firestore -> d1`.

### Task 9: Deploy e cutover

**Files:** Create `.github/workflows/deploy.yml` (`cloudflare/wrangler-action`, `apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}`); Modify `README.md` (setup novo, `.dev.vars`)

- [ ] **Step 1:** Fazer `wrangler secret put` de cada secret das Global Constraints e `wrangler d1 migrations apply snip --remote`.
- [ ] **Step 2:** Deploy no `*.workers.dev` e repetir o smoke da Task 7, Step 2, na URL de produção.
- [ ] **Step 3:** Rodar o seed remoto (Task 8), apontar o domínio para o Worker (Custom Domain), atualizar `BASE_URL` e a callback do Google OAuth.
- [ ] **Step 4:** Desligar o projeto na Vercel depois de 1 semana sem erro. Commit `ci: deploy cloudflare`.

---

**Fora do escopo (YAGNI):** a limpeza de links públicos inativos (`getInactivePublicLinks`) não tem rota nem cron chamando hoje. Se precisar, vira um Cron Trigger depois. KV como cache do redirect fica para quando o D1 aparecer como gargalo de latência.
