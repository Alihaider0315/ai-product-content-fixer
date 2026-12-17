# AI Product Content Fixer

Shopify app (App 3 of Ali Haider's 4-app portfolio) that audits a store's
products and fixes thin content in one click:

- **Product descriptions** — generates a complete description when one is
  missing or too short.
- **Image alt text** — generates a descriptive alt text for every product
  image that has none (accessibility + image SEO).
- **SEO meta** — generates an SEO title (≤ 60 chars) and meta description
  (≤ 160 chars) when they are missing.

The admin **Content Fixer** page lists up to 50 products with Polaris
issue badges ("Missing or short description", "Missing image alt text",
"Missing SEO title or meta description", or "Looks good") and a **Fix
content** button per product. A summary line shows how many checked
products need fixes, the total issue count and the most common issue,
and products are sorted worst-first so the biggest gaps get fixed first. A fix writes back via the Admin GraphQL API:

- `productUpdate` for description + SEO,
- `fileUpdate` for image alt text (alt text lives on product media/files;
  if a store's API version returns legacy image ids that `fileUpdate`
  rejects, the fix still succeeds and the alt-text suggestions are shown
  in the UI instead),
- a `content_fixer.last_fix` metafield recording when/how it was fixed.

Scopes: `read_products,write_products,write_metafields`
(see `shopify.app.toml`).

## AI: bring your own key — with a no-key fallback

No paid service is bought or bundled by this app.

- Set **`OPENAI_API_KEY`** (your own OpenAI key) → copy is generated with
  the OpenAI Chat Completions API (plain `fetch`, no SDK dependency;
  model overridable with `OPENAI_MODEL`, default `gpt-4o-mini`).
- Or set **`ANTHROPIC_API_KEY`** (your own Anthropic key) → used when no
  OpenAI key is present (`ANTHROPIC_MODEL`, default
  `claude-3-5-haiku-latest`).
- **No key at all → fallback mode.** `app/lib/ai-content.server.ts`
  contains a deterministic, rule/template-based generator that builds a
  description, alt texts and SEO meta from the product's title, vendor,
  product type and tags. Output is clearly marked
  (`source: "fallback-template"` plus an HTML comment in the description),
  so the app fully works and can be demoed/reviewed with zero AI cost.
  Any AI API error also falls back to this generator instead of failing.

## Setup (local development)

Prerequisites: Node 20.19+/22.12+, a **free Shopify Partner account**
(partners.shopify.com) and a development store.

```bash
npm install
cp .env.example .env        # optional: add your own OPENAI_API_KEY / ANTHROPIC_API_KEY
npx @shopify/cli@latest app config link   # link to your Partner app, fills client_id
npx @shopify/cli@latest app dev           # press `p` to open the dev store preview
```

`shopify app dev` fills `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET` and
`SHOPIFY_APP_URL` in `.env`. Session storage is Prisma + SQLite
(`prisma/schema.prisma`), fine for MVP/dev; switch the datasource to
Postgres/MySQL for production hosting.

## Project structure

```
app/
  lib/ai-content.server.ts        generator: OpenAI / Anthropic / fallback + auditProduct()
  routes/app.content-fixer.tsx    product list, issue badges, Fix action (productUpdate/fileUpdate/metafieldsSet)
  routes/app._index.tsx           home / explanation page
  routes/app.tsx                  embedded app shell + nav
  routes/auth.$.tsx               OAuth catch-all (login)
  routes/webhooks.app.*.tsx       app/uninstalled, app/scopes_update
  shopify.server.ts               shopifyApp() config (App Store distribution)
  db.server.ts                    Prisma client
prisma/schema.prisma              Session model
shopify.app.toml                  app name + access scopes
```

## App Store next steps (not done in this MVP)

1. Create the app in the Partner Dashboard and `app config link` it.
2. Host the Remix app on a public HTTPS host (e.g. Fly.io, Render,
   Railway, Shopify Oxygen where eligible) and set `SHOPIFY_APP_URL`.
3. Add the mandatory GDPR compliance webhooks
   (`customers/data_request`, `customers/redact`, `shop/redact`),
   a privacy policy URL, app listing copy, screenshots and pricing plan
   in the Partner Dashboard.
4. Test on a development store (including fallback mode with no AI key),
   then submit for Shopify App Store review.

## Status

MVP code complete, written on the official Shopify Remix app pattern
(`authenticate.admin`, Polaris, Admin GraphQL). A full
`npm install && npm run build` was **not** run in the build environment
for this commit (resource/time limits) — run it after `npm install`
locally before deploying; do not treat this repo as build-verified yet.

---

## Built by Ali Haider

Senior Full Stack Developer & WordPress expert from Karachi — founder of [Digitrix](https://digitrix.net) and [ToolsVato](https://toolsvato.com). 48+ live projects (24 WordPress/Shopify + 24 JavaScript/MERN), 7 free Shopify apps.

Hire me / see the full portfolio: [alihaiderdev.netlify.app](https://alihaiderdev.netlify.app/?utm_source=github&utm_medium=referral)
