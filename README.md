# 🔗 Snip - Encurtador de Links Inteligente

![Bun](https://img.shields.io/badge/Bun-000000?style=for-the-badge&logo=bun&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-F38020?style=for-the-badge&logo=cloudflare&logoColor=white)
![Cloudflare D1](https://img.shields.io/badge/Cloudflare_D1-F38020?style=for-the-badge&logo=cloudflare&logoColor=white)
![Hono](https://img.shields.io/badge/Hono-E36002?style=for-the-badge&logo=hono&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)

Encurtador de links com analytics, links protegidos por senha ou com expiração e QR Code. Roda inteiro num único Cloudflare Worker.

**🌐 [snip.mxrqz.com](https://snip.mxrqz.com)** · 📖 [Case study](CASE_STUDY.md)

## 🏗️ Stack

| Camada | Tecnologia |
|---|---|
| Runtime / hospedagem | Cloudflare Workers (um Worker serve API, redirect e SPA na mesma origem) |
| API | Hono |
| Banco | Cloudflare D1 (SQLite) |
| Autenticação | Better Auth (e-mail + senha, sessão por cookie) |
| E-mail | Cloudflare Email Service (reset de senha) |
| Frontend | Vite + React 19 + React Router 7 |
| UI | Tailwind CSS 4 + shadcn/ui + Motion |
| Testes | Vitest + `@cloudflare/vitest-plugin` (workerd + D1 reais) |
| Monorepo | Bun workspaces |
| Deploy | Workers Builds (integração Git da Cloudflare), sem CI |

```
apps/
  api/   Worker Hono: /api/*, /:code (redirect), assets do SPA
    src/         rotas (links, dashboard, analytics, redirect, newsletter), auth, sessão
    migrations/  schema D1 (Better Auth + links, clicks, newsletter)
    test/        testes de integração no workerd
  web/   SPA Vite + React (build em apps/web/dist, servido pelo Worker)
scripts/ seed único Firestore/Clerk → D1 (migração da stack antiga)
```

Como uma requisição flui:
- `GET /:code` busca o link no D1 e responde 302 para a URL de destino. O clique (país/cidade via `request.cf`, device, browser, UTM e IP com hash salgado) é gravado em `waitUntil`, sem atrasar o redirect.
- Link com senha → `/protected/:code`; link expirado → `/expired`.
- `/api/*` → Hono. `/api/auth/*` → Better Auth.
- Qualquer outra rota → assets do SPA, com fallback para `index.html`.

## ✨ Funcionalidades

- **Encurtamento** com códigos `nanoid(5)` (público, sem login, ou ligado à sua conta)
- **Links com senha** (PBKDF2, a senha nunca vai na URL) e **data de expiração**
- **Dashboard** com paginação, busca fuzzy (Ctrl+Shift+F), Spotlight (Cmd+K), Floating Dock e QR Code com logo
- **Analytics por link** (`/analytics/:code`): cliques, cliques únicos, horários de pico, países/regiões, dispositivos, browsers, SO, referrers e UTMs, tudo calculado em SQL
- **Conta**: cadastro, login e "esqueci a senha" por e-mail
- **Newsletter** na landing (inscritos salvos no D1)
- Tema dark, responsivo

## 🚀 Desenvolvimento local

```bash
bun install
cp apps/api/.dev.vars.example apps/api/.dev.vars   # preencha BETTER_AUTH_SECRET e IP_SALT
cd apps/api && bunx wrangler d1 migrations apply snip --local && cd ../..
bun --filter web build   # uma vez: o wrangler dev exige que apps/web/dist exista
bun run dev              # wrangler dev (8787) + vite (5173, com proxy de /api)
```

O `.dev.vars` sobrescreve `BASE_URL` para localhost e define `TRUSTED_ORIGINS=http://localhost:5173`. Em produção valem só os `vars` do `wrangler.jsonc`. Localmente o e-mail de reset é simulado, e o conteúdo aparece no log do wrangler.

### Scripts
```bash
bun run dev               # api + web
bun run test              # testes da API
bun run deploy            # build do web + wrangler deploy (manual; em produção quem faz é o Workers Builds)
bun run migrate:firestore # seed único da stack antiga (ver docs/migracao-cloudflare.md)
```

## ☁️ Deploy

Cada push em `main` dispara o Workers Builds, que roda build, migrations do D1 e deploy. Configuração:
- Root directory: `/`
- Build command: `bun install --frozen-lockfile && bun --filter web build`
- Deploy command: `cd apps/api && bunx wrangler d1 migrations apply snip --remote && bunx wrangler deploy`

Secrets do Worker: `BETTER_AUTH_SECRET` e `IP_SALT`. Os vars (`BASE_URL`, `MAIL_FROM`) ficam em `apps/api/wrangler.jsonc`.

A migração da stack antiga (Vercel + Firestore + Clerk) está em [docs/migracao-cloudflare.md](docs/migracao-cloudflare.md).

## 📋 Roadmap

- [ ] Export de analytics (CSV/JSON)
- [ ] Slugs customizados
- [ ] Editar e excluir links pelo dashboard
- [ ] API pública com API keys e rate limiting
- [ ] Planos Free/Premium
- [ ] Operações em lote (encurtar e importar via CSV)
- [ ] Extensão de navegador
- [ ] Cache de redirect em KV, se o D1 virar gargalo

## 🔧 Troubleshooting

**Banco local sem tabelas**
```bash
cd apps/api && bunx wrangler d1 migrations apply snip --local
```

**E-mail de reset não chega**
```bash
cd apps/api && bunx wrangler email sending list   # o domínio precisa aparecer, e o MAIL_FROM tem que ser dele
```

**`wrangler dev` falha com NonExistentAssetsDirError**
```bash
bun --filter web build
```

## 🤝 Contribuição

1. Fork o projeto
2. Crie uma branch (`git checkout -b feature/minha-feature`)
3. Rode `bun run test`
4. Abra um Pull Request

---

<div align="center">
  <p><strong>Bun</strong> • <strong>Cloudflare Workers</strong> • <strong>D1</strong> • <strong>Hono</strong> • <strong>Better Auth</strong> • <strong>Vite</strong> • <strong>React</strong> • <strong>TypeScript</strong> • <strong>Tailwind CSS</strong></p>
</div>
