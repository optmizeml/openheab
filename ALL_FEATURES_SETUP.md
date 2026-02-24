# All Features Working – Setup Checklist

Get ExecuteOS running locally with all features enabled.

## 1. Dependencies

```bash
npm install
```

## 2. Environment Variables

Copy and fill `.env.local`:

```bash
cp env.example .env.local
# Edit .env.local with your values
```

**Required:**

| Variable | Where to get it |
|----------|-----------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API |
| `OPENAI_API_KEY` | platform.openai.com |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google Cloud Console |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | Stripe Dashboard |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` (local) |

**For migration 110 (Node script):**

| Variable | Where to get it |
|----------|-----------------|
| `DATABASE_URL` | Supabase → Project Settings → Database → Connection string (URI) |

## 3. Database Migrations

Migrations should be applied in Supabase. Use one of:

### Option A: Supabase CLI (recommended if installed)

```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

### Option B: Migration 110 only (if schema already exists)

If your schema is up to date but `check_applied_migrations` needs updating:

```bash
# Add DATABASE_URL to .env.local first
npm run migrate:110
```

### Option C: Supabase SQL Editor

1. Supabase Dashboard → SQL Editor
2. Run migrations from `supabase/migrations/` in order (001, 002, … 110)
3. For 110: copy the full contents of `scripts/run-110-migration.sql`

## 4. Verify Setup

```bash
npm run verify:prod-env
```

This checks env vars, Stripe keys, OAuth redirects, and migrations. A report is written to `PROD_ENV_REPORT.md`.

## 5. Start Dev Server

```bash
npm run dev
```

Open http://localhost:3000

## 6. Quick Tests

- **Health:** http://localhost:3000/api/healthz → `{"status":"ok"}`
- **Landing:** http://localhost:0/
- **Demo:** http://localhost:3000/demo
- **Login:** http://localhost:3000/auth/login

## Troubleshooting

| Issue | Fix |
|-------|-----|
| "check_applied_migrations failed" | Run `npm run migrate:110` (add DATABASE_URL to .env.local) |
| "Table not found" | Run migrations in Supabase SQL Editor (scripts/migrations-to-run.sql or individual files) |
| OAuth redirect error | Set NEXT_PUBLIC_APP_URL to your dev URL |
| Stripe webhook (local) | Use `stripe listen --forward-to localhost:3000/api/stripe/webhook` |

## Stripe (Billing)

- Create products in Stripe Dashboard
- Set `STRIPE_PRO_PRICE_ID`, `STRIPE_ELITE_PRICE_ID` in .env.local
- For local webhooks: `stripe listen --forward-to localhost:3000/api/stripe/webhook`

## Optional Integrations

- **Slack** – OAuth keys for Slack connector
- **Zoom** – OAuth keys for meeting management
- **Twilio** – For voice/calling features
