**Snip** é um encurtador de links com analytics, links protegidos e QR Code. Começou em Next.js na Vercel, com Firestore e Clerk, e foi migrado para um monorepo que roda inteiro num único Cloudflare Worker, com D1 e Better Auth.

### **Visão geral**
- **Arquitetura:** monorepo Bun com `apps/api` (Worker Hono) e `apps/web` (SPA Vite)
- **Runtime:** Cloudflare Workers (workerd), servindo API, redirect e SPA na mesma origem
- **Linguagem:** 100% TypeScript
- **Frontend:** React 19 + React Router 7, build com Vite
- **Banco:** Cloudflare D1 (SQLite)
- **Autenticação:** Better Auth (e-mail + senha, sessão por cookie)
- **E-mail:** Cloudflare Email Service
- **UI:** Tailwind CSS 4 + shadcn/ui + Motion
- **Deploy:** Workers Builds (push em `main` → build, migrations, deploy)

---

## **Arquitetura**

```mermaid
flowchart LR
  U[Navegador] -->|snip.mxrqz.com| W[Worker snip]
  W -->|"/api/auth/*"| BA[Better Auth]
  W -->|"/api/*"| H[Rotas Hono]
  W -->|"/:code"| R[Redirect]
  W -->|demais rotas| A[Assets do SPA<br/>apps/web/dist]
  BA --> D1[(D1)]
  H --> D1
  R --> D1
  BA -->|reset de senha| E[Email Service]
```

Um Worker só, com `run_worker_first`, decide cada rota. Como front e API ficam na mesma origem, o cookie de sessão do Better Auth funciona sem CORS, e o SPA chama `fetch('/api/...')` direto.

---

## **Fluxos**

### **1. Encurtamento**

```mermaid
sequenceDiagram
  participant SPA
  participant API as Worker (Hono)
  participant DB as D1
  SPA->>API: POST /api/encurtar {url, password?, expiresAt?}
  API->>API: sessão (Better Auth) + normalizeUrl (só http/https)
  API->>API: hash PBKDF2 da senha (se houver)
  API->>DB: INSERT links (nanoid(5), até 3 tentativas em colisão)
  API-->>SPA: 201 {shortUrl, analyticsUrl}
```

### **2. Redirecionamento**

```mermaid
sequenceDiagram
  participant V as Visitante
  participant W as Worker
  participant DB as D1
  V->>W: GET /abc12
  W->>DB: SELECT url, expires_at, password_hash
  alt expirado
    W-->>V: 302 /expired
  else com senha
    W-->>V: 302 /protected/abc12
  else normal
    W-->>V: 302 url de destino
    W--)DB: waitUntil: INSERT clicks + clicks = clicks + 1
  end
```

O clique é gravado em `ctx.waitUntil`, sem atrasar o redirect. A geolocalização vem de `request.cf`, sem nenhuma API externa. O IP é guardado só como `SHA-256(ip + IP_SALT)`.

### **3. Dashboard e analytics**

```mermaid
sequenceDiagram
  participant SPA
  participant API as Worker
  participant DB as D1
  SPA->>API: GET /api/analytics/abc12 (cookie)
  API->>DB: link é do usuário? (senão 404)
  API->>DB: GROUP BY país, device, browser, SO, referrer, UTM, hora
  API-->>SPA: totais, únicos (COUNT DISTINCT ip_hash), breakdowns
```

---

## **Modelo de dados (D1)**

```sql
links (
  code TEXT PRIMARY KEY,
  url TEXT NOT NULL,
  user_id TEXT REFERENCES user(id),   -- NULL = link público
  password_hash TEXT,                 -- pbkdf2$100000$salt$hash
  expires_at INTEGER,                 -- unix seconds
  clicks INTEGER, last_click_at INTEGER, created_at INTEGER
)
clicks (
  code, at, ip_hash, country, region, city,
  device, browser, os, referer, utm_source, utm_medium, utm_campaign
)
newsletter (email TEXT PRIMARY KEY, source, created_at)
-- + user, session, account, verification (Better Auth)
```

Analytics não ficam em agregados pré-computados: cada consulta faz `GROUP BY` direto nas linhas de `clicks`, com índice em `(code, at)`.

---

## **Funcionalidades**

### **Encurtamento**
- `nanoid(5)` gerado a cada chamada, com retry em colisão de PK
- Validação: só `http:`/`https:` e host com ponto (bloqueia `javascript:`, `data:` e similares)
- Links públicos, sem login, ou ligados à conta

### **Proteção de links**
- Senha com PBKDF2-SHA256 (100k iterações, salt de 16 bytes) e comparação em tempo constante
- A senha é enviada por `POST /api/verify-password` e nunca aparece na URL
- Expiração checada no redirect e na verificação de senha

### **Dashboard**
- Paginação, busca fuzzy (Fuse.js, Ctrl+Shift+F), Spotlight (Cmd+K), Floating Dock
- QR Code com logo para cada link
- Indicador de link protegido (o hash nunca sai da API)

### **Analytics**
- Cliques totais e únicos, horários de pico, países e regiões, dispositivos, browsers, SO, referrers e UTMs

---

## **Segurança**
- Sessão do Better Auth em cookie, com checagem de origem (`trustedOrigins`)
- Todas as rotas privadas passam por `requireUser`, e cada link é filtrado por `user_id`. Link de outro usuário responde 404, igual a inexistente.
- SQL sempre com parâmetros vinculados (`.bind()`); nomes de coluna só de uma whitelist fixa
- IP nunca é gravado cru
- Rate limiting na borda (regra da Cloudflare) para `/api/verify-password` e `/api/public/encurtar`

---

## **Testes**
- Vitest com `@cloudflare/vitest-plugin`: os testes rodam no workerd com D1 real e as migrations aplicadas
- Cobrem auth, criação de links, ownership, paginação, redirect (expirado, com senha, colisão com rotas do SPA), verify-password, analytics e newsletter

---

## **Migração da stack antiga**

| Antes | Depois | Por quê |
|---|---|---|
| Next.js (App Router) na Vercel | Vite SPA + Worker Hono | As páginas já eram quase todas client-side; o único SSR relevante era o redirect, que fica melhor como handler puro no Worker |
| Firestore | D1 | O redirect antigo varria todos os usuários para achar um código. No D1 é uma busca por PK, e os analytics viram SQL |
| Clerk | Better Auth | Auth na própria base, sem serviço externo, com D1 nativo |
| Resend | Cloudflare Email Service | Um binding no Worker, sem API key |
| Vercel | Workers Builds | Deploy direto da Cloudflare a cada push |

Bugs da versão antiga corrigidos no caminho:
- O short code era gerado uma vez por processo (constante de módulo)
- A senha do link era guardada em texto puro e trafegava na query string
- A geolocalização era mock

Os dados foram migrados por um script único (`scripts/`). Ele gera um seed SQL, faz hash de senhas e IPs, resolve códigos duplicados e descarta URLs inválidas. Os links `snip.vercel.app` antigos continuam funcionando via redirect 308.

---

**Tecnologias:** Bun • Cloudflare Workers • D1 • Hono • Better Auth • Vite • React • TypeScript • Tailwind CSS

**Contato:** mxrqzz@gmail.com | **Portfolio:** https://mxrqz.com | **LinkedIn:** https://linkedin.com/in/mxrqz | **Github:** https://github.com/mxrqz
