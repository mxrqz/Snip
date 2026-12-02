# Migração Vercel/Firestore/Clerk → Cloudflare

Passo a passo único para tirar o Snip da stack antiga (Next.js na Vercel, Firestore e Clerk) e colocar no Worker `snip`. Depois do cutover, este documento vira só histórico.

## 1. Infra na Cloudflare

1. `bunx wrangler d1 create snip` e coloque o `database_id` em `apps/api/wrangler.jsonc` (já feito).
2. Secrets do Worker (`bunx wrangler secret put <NOME>` em `apps/api`, ou pelo dashboard): `BETTER_AUTH_SECRET` e `IP_SALT`. Gere cada um com `openssl rand -base64 32` e guarde o `IP_SALT`, porque o seed precisa do mesmo valor.
3. `BASE_URL` (`https://snip.mxrqz.com`) e `MAIL_FROM` (`noreply@snip.mxrqz.com`) estão nos `vars` de `apps/api/wrangler.jsonc`.
4. Email Service (precisa do plano Workers Paid): `bunx wrangler email sending enable snip.mxrqz.com`, ou pelo dashboard. O `MAIL_FROM` tem que ser desse domínio.
5. Workers Builds: no Worker `snip` → Settings → Builds, conecte o repositório na branch `main`:
   - Root directory: `/`
   - Build command: `bun install --frozen-lockfile && bun --filter web build`
   - Deploy command: `cd apps/api && bunx wrangler d1 migrations apply snip --remote && bunx wrangler deploy`
6. Custom Domain `snip.mxrqz.com` no Worker.
7. Rate limiting: crie uma regra no dashboard para `/api/verify-password` e `/api/public/encurtar`.

## 2. Smoke test

Na URL `*.workers.dev`, faça no navegador: cadastro, link com senha, abrir o link, dashboard, analytics e "esqueci a senha".

## 3. Cutover

1. **Congelar a Vercel.** Troque o deploy por um redirect 308 catch-all e **mantenha-o no ar**, senão os links `snip.vercel.app/xxxxx` já compartilhados quebram. Isso também para as escritas no Firestore. `vercel.json`:
   ```json
   { "redirects": [{ "source": "/:path*", "destination": "https://snip.mxrqz.com/:path*", "permanent": true }] }
   ```
2. **Seed do Firestore/Clerk no D1**, uma única vez e com o D1 vazio:
   ```bash
   export FIREBASE_SERVICE_ACCOUNT_KEY=/caminho/key.json CLERK_SECRET_KEY=sk_live_...
   export IP_SALT=$(grep ^IP_SALT= apps/api/.dev.vars | cut -d= -f2-)   # o mesmo do Worker
   bun run migrate:firestore -- --dump-json /tmp/snap.json   # gera scripts/out/seed.sql e mostra as contagens
   cd apps/api && bunx wrangler d1 execute snip --remote --file ../../scripts/out/seed.sql   # teste com --local antes
   ```
   - Confira que `source.links - skippedLinks - duplicateCodes - invalidUrls == seeded.links` e compare com `SELECT COUNT(*)` no D1.
   - O seed não tem transação. Se falhar no meio, ou se você rodar de novo, vai dar erro de PK, então zere o D1 antes de tentar outra vez.
   - Se o `bun run` engolir as flags, rode direto: `bun scripts/migrate-firestore.ts --dump-json ...`.
3. **Usuários do Clerk** não têm senha no D1. Eles entram por "Esqueci a senha", e o reset cria a credencial.
4. **Depois do cutover**, coloque `"workers_dev": false` em `apps/api/wrangler.jsonc`, porque os POSTs de auth só funcionam a partir do `BASE_URL`.
5. Quando o seed estiver conferido, dá para remover `scripts/` e a devDependency `firebase-admin`.
