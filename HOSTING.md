# Hosting — AI Product Content Fixer (Vercel + Neon Postgres)

This app is a Remix (Vite) Shopify app. Vercel auto-detects the Remix
framework when the GitHub repo is imported — no `vercel.json` is needed.
The `start` script in `package.json` (`remix-serve`) is only for
self-hosting and is ignored by Vercel.

## Vercel project settings

- **Framework Preset:** Remix (auto-detected)
- **Build Command (override):** `npx prisma generate && npx prisma migrate deploy && npm run build`
- **Root Directory:** repository root

## Environment variables (Vercel → Settings → Environment Variables)

Set these for the Production environment. Names only — never commit values.

| Name | Value source |
| --- | --- |
| `SHOPIFY_API_KEY` | The app's public `client_id` from `shopify.app.toml` (`e40f1e1f1a5aa298da965730c11d1d39`) |
| `SHOPIFY_API_SECRET` | Partner Dashboard → Apps → AI Product Content Fixer → Settings → Client secret. Never write this value in any file or chat. |
| `SHOPIFY_APP_URL` | The Vercel deployment URL (e.g. `https://ai-product-content-fixer-<...>.vercel.app` or the custom domain). Only known after the first deploy — set it, then redeploy once. |
| `SCOPES` | Copy the scopes string from `shopify.app.toml`: `read_products,write_products,write_metafields` |
| `DATABASE_URL` | Neon Postgres connection string for this app's Neon project/database (pooled connection string is fine). |

## Database migrations

Migrations run as part of the Vercel build command above
(`prisma migrate deploy`). The initial Postgres migration lives in
`prisma/migrations/20261206042853_init_postgres/` (creates the `Session`
table used by `PrismaSessionStorage`). To run migrations manually from a
local checkout instead, set the production `DATABASE_URL` and run:

```bash
npx prisma migrate deploy
```

## After the first deploy

1. Set `SHOPIFY_APP_URL` in Vercel to the deployment URL and redeploy.
2. In the Shopify Partner Dashboard (Apps → AI Product Content Fixer →
   Settings), set:
   - **App URL:** the same value as `SHOPIFY_APP_URL`
   - **Allowed redirection URL(s):**
     - `<SHOPIFY_APP_URL>/auth/callback`
     - `<SHOPIFY_APP_URL>/auth/shopify/callback`
     - `<SHOPIFY_APP_URL>/api/auth/callback`
3. Install the app on the dev store (Ali Apps Test) and run a smoke test:
   open the embedded admin, pick a product, run a content fix and check
   the result.

## Notes / risks

- `shopify.app.toml` currently carries no `application_url` and an empty
  `[auth] redirect_urls` list, so the App URL and allowed redirection
  URLs must be set in the Partner Dashboard (step 2 above). If the config
  is later linked via `shopify app config link`, keep the two in sync.
- Webhook URLs in `shopify.app.toml` are relative paths, so they follow
  `SHOPIFY_APP_URL` automatically.
- The app can also use the merchant's own OpenAI/Anthropic API key at
  runtime (entered in the admin UI, not an env var) — no extra Vercel
  env var is needed for hosting.
