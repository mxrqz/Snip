# 🔗 Snip - Encurtador de Links Inteligente

![Bun](https://img.shields.io/badge/Bun-000000?style=for-the-badge&logo=bun&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-F38020?style=for-the-badge&logo=cloudflare&logoColor=white)
![Hono](https://img.shields.io/badge/Hono-E36002?style=for-the-badge&logo=hono&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)

Um encurtador de links moderno com analytics avançados, interface elegante e sistema de autenticação robusto.

## 🏗️ Stack

Monorepo Bun com dois apps: `apps/api` (Worker Hono + D1 + Better Auth, e-mail via Cloudflare Email Service) e `apps/web` (SPA Vite + React + Tailwind + shadcn/ui).
O Worker serve a SPA (`apps/web/dist`) como assets estáticos e a API em `/api/*`. Deploy automático pela integração Git da Cloudflare (Workers Builds), sem CI.

## 🚀 Desenvolvimento local

```bash
bun install
cp apps/api/.dev.vars.example apps/api/.dev.vars   # preencha os valores
cd apps/api && bunx wrangler d1 migrations apply snip --local && cd ../..
bun --filter web build   # uma vez: o wrangler dev exige que apps/web/dist exista
bun run dev
```

`.dev.vars` sobrescreve `BASE_URL` para localhost e define `TRUSTED_ORIGINS=http://localhost:5173` (Vite dev server). Em produção valem só os `vars` do `wrangler.jsonc`. O e-mail de reset é simulado localmente (conteúdo no log do wrangler).

### Testes
```bash
bun run test   # vitest da API
```

## ☁️ Primeiro deploy / cutover

Faça na ordem:

1. `bunx wrangler d1 create snip` e coloque o `database_id` em `apps/api/wrangler.jsonc`.
2. Secrets, um por vez (`bunx wrangler secret put <NOME>` em `apps/api`): `BETTER_AUTH_SECRET` e `IP_SALT` (gere com `openssl rand -base64 32`).
3. `BASE_URL` (`https://snip.mxrqz.com`) e `MAIL_FROM` (`noreply@snip.mxrqz.com`) já estão em `apps/api/wrangler.jsonc`.
4. Email Service (plano Workers Paid): `bunx wrangler email sending enable <domínio>` (ou pelo dashboard). O `MAIL_FROM` precisa ser desse domínio.
5. Usuários migrados do Clerk não têm senha no D1: entram por "Esqueci a senha" (o reset cria a credencial).
6. Migrations remotas: `cd apps/api && bunx wrangler d1 migrations apply snip --remote`.
7. Deploy: `bun run deploy` (build do web + `wrangler deploy`).
8. Seed do Firestore/Clerk no D1, **uma única vez, com o D1 vazio**:
   ```bash
   export FIREBASE_SERVICE_ACCOUNT_KEY=/path/key.json CLERK_SECRET_KEY=sk_live_... IP_SALT=<mesmo valor do secret do Worker>
   bun run migrate:firestore -- --dump-json /tmp/snap.json   # gera scripts/out/seed.sql e mostra contagens origem vs. seed
   cd apps/api && bunx wrangler d1 execute snip --remote --file ../../scripts/out/seed.sql   # rode com --local antes
   ```
   Confira `source.links - skippedLinks == seeded.links` e compare com `COUNT(*)` no D1. Os ids de usuário são UUIDs novos a cada execução e o seed não tem transação: reexecutar dá erro de PK/unique e falha no meio deixa dados parciais, então resete o D1 antes de tentar de novo. Se o `bun run` engolir as flags, use `bun scripts/migrate-firestore.ts --dump-json ...`.
9. (feito) Domínio `snip.mxrqz.com` já está em `apps/web` (`index.html`, `public/sitemap.xml`, `public/robots.txt`).
10. Configure o Custom Domain no Worker (dashboard Cloudflare).
11. Integração Git (Workers Builds): no dashboard, Worker `snip` → Settings → Builds → conecte o repositório, branch `main`:
    - Root directory: `/`
    - Build command: `bun install --frozen-lockfile && bun --filter web build`
    - Deploy command: `cd apps/api && bunx wrangler d1 migrations apply snip --remote && bunx wrangler deploy`

    A partir daí cada push em `main` faz build + migrations + deploy. Conecte só depois dos passos 1-10 (com o `database_id` placeholder o deploy falha).
12. Cutover, nesta ordem:
    1. No momento do seed (passo 8), troque o deploy da Vercel por um redirect 308 catch-all para o novo domínio e **mantenha-o ativo** (isso também congela as escritas no Firestore antes do seed). `vercel.json`:
       ```json
       { "redirects": [{ "source": "/:path*", "destination": "https://<domínio>/:path*", "permanent": true }] }
       ```
    2. Antes do cutover, rode o smoke test no navegador na URL workers.dev (signup, link com senha, redirect, dashboard, analytics).
    3. Antes do cutover, crie uma regra de rate limiting na Cloudflare para `/api/verify-password` e `/api/public/encurtar`.
    4. Após o cutover, defina `workers_dev: false` em `apps/api/wrangler.jsonc` (ou adicione o host workers.dev a `TRUSTED_ORIGINS`): os POSTs de auth só funcionam a partir de `BASE_URL`.

## ✨ Funcionalidades Atuais

### 🚀 Core Features
- [x] **Encurtamento de URLs** - Sistema otimizado com códigos únicos
- [x] **Dashboard Completo** - Interface moderna para gerenciamento
- [x] **Autenticação Segura** - Better Auth (e-mail+senha)
- [x] **QR Code Generator** - Geração automática para cada link
- [x] **Sistema de Busca** - Busca fuzzy com atalhos (Ctrl+Shift+F)
- [x] **Floating Dock** - Navegação rápida e intuitiva
- [x] **Tema Dark** - Interface escura como padrão
- [x] **Responsivo** - Otimizado para mobile e desktop

### 🔒 Proteção de Links (Recém Implementado)
- [x] **Links com Senha** - Proteção por senha para usuários logados
- [x] **Data de Expiração** - Links com tempo de vida limitado
- [x] **Dashboard de Proteção** - Visualização de status de proteção
- [x] **Autenticação de Links** - Página de verificação de senha
- [x] **Toast Notifications** - Feedback visual para ações
- [x] **Show/Hide Password** - Visualização controlada de senhas no dashboard

### 📊 Analytics (Implementado Quase Completo)
- [x] **Tracking Básico** - Contagem de cliques por link
- [x] **Stats Dashboard** - Métricas básicas no dashboard  
- [x] **Analytics Avançados** - Sistema completo com métricas detalhadas
- [x] **Dashboard Individual** - Analytics por link (`/analytics/:code`)
- [x] **Métricas Geográficas** - Rastreamento de país, região e cidade
- [x] **Tracking de Dispositivos** - Browser, OS, mobile/desktop
- [x] **Análise Temporal** - Horários e padrões de acesso
- [x] **Charts Interativos** - Visualização com componentes modernos
- [ ] **Export de Dados** - CSV/JSON (planejado para futuro)


## 📋 Roadmap - Features Pendentes

### 🎯 **Próximas Prioridades**
- [ ] **Planos Premium & Monetização**
  - [ ] Sistema de planos (Free/Premium)
  - [ ] Links customizados (custom slugs) - Premium
  - [ ] Limite de links para usuários Free
  - [ ] Dashboard de billing e subscriptions

- [ ] **API Pública** 
  - [ ] Documentação completa da API
  - [ ] Rate limiting implementado
  - [ ] API keys para desenvolvedores
  - [ ] SDK/Libraries para linguagens populares

### 🚀 **Funcionalidades Futuras**
- [ ] **Bulk Operations**
  - [ ] Bulk URL shortening
  - [ ] Bulk deletion de links
  - [ ] Import/Export via CSV
  - [ ] Batch operations no dashboard

- [ ] **Performance & Produção** (Futuro)
  - [ ] Redis cache para alta performance
  - [ ] CDN para assets estáticos  
  - [ ] Monitoring avançado
  - [ ] Error boundaries globais
  - [ ] SEO optimization completo

- [ ] **Browser Extension**
  - [ ] Chrome extension
  - [ ] Firefox add-on
  - [ ] One-click shortening
  - [ ] Context menu integration

### 🔮 **Features Avançadas** (Longo Prazo)
- [ ] **Integração e APIs**
  - [ ] Webhooks para eventos
  - [ ] Mobile app (React Native)
  - [ ] Zapier integration
  - [ ] Teams e colaboração

- [ ] **Social Features**
  - [ ] Link sharing via redes sociais
  - [ ] Public link directories
  - [ ] Link collections/folders
  - [ ] Community features

### 💡 Prioridade Baixa
- [ ] **Features Avançadas**
  - [ ] A/B testing para links
  - [ ] Geolocation-based redirects
  - [ ] Device-specific redirects
  - [ ] Link retargeting pixels
  - [ ] Advanced URL validation

- [ ] **Admin & Moderation**
  - [ ] Admin dashboard
  - [ ] Content moderation
  - [ ] Spam detection
  - [ ] User management system

- [ ] **Monetização**
  - [ ] Premium features
  - [ ] Usage-based pricing
  - [ ] White-label solution
  - [ ] Analytics API subscription

## 🛠️ Desenvolvimento

### Scripts Disponíveis
```bash
bun run dev               # api (wrangler dev) + web (vite)
bun run test              # testes da API
bun run deploy            # build do web + wrangler deploy
bun run migrate:firestore # gera o seed do D1 a partir do Firestore/Clerk
```

### Padrões de Código
- **SOLID Principles** - Arquitetura limpa
- **Clean Code** - Código legível e maintível
- **TypeScript** - Type safety completo
- **Component Composition** - Reutilização de componentes

## 📊 Métricas do Projeto

### Funcionalidades Implementadas
- ✅ **Core Features** (8/8) - 100%
- ✅ **Proteção de Links** (6/6) - 100%
- ✅ **Analytics Avançados** (7/8) - 87.5%
- ⚠️ **API Pública** (0/4) - 0% (Próxima prioridade)
- ❌ **Planos Premium** (0/4) - 0% (Próxima prioridade)

### Status Geral: **🟢 Funcional e Estável**
*Sistema principal completo com todas as funcionalidades core implementadas*

## 🤝 Contribuição

1. Fork o projeto
2. Crie uma branch para sua feature (`git checkout -b feature/AmazingFeature`)
3. Commit suas mudanças (`git commit -m 'Add some AmazingFeature'`)
4. Push para a branch (`git push origin feature/AmazingFeature`)
5. Abra um Pull Request

## 📝 Licença

Este projeto está sob a licença MIT. Veja o arquivo [LICENSE](LICENSE) para mais detalhes.

## 🔧 Troubleshooting

**Banco local sem tabelas**
```bash
cd apps/api && bunx wrangler d1 migrations apply snip --local
```

**E-mail de reset não chega**
```bash
cd apps/api && bunx wrangler email sending list   # domínio precisa aparecer; MAIL_FROM tem de ser dele
```

---

<div align="center">
  <p>Feito com ❤️ usando as melhores tecnologias modernas</p>
  <p><strong>Bun</strong> • <strong>Cloudflare Workers</strong> • <strong>Hono</strong> • <strong>React</strong> • <strong>TypeScript</strong> • <strong>Tailwind CSS</strong></p>
</div>
