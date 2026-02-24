# Launch Blockers Gate

The script `scripts/assert-launch-blockers-green.ts` runs before deploy (in `npm run launch:prod` and `launch:staging`) and **exits with code 1** if any launch blocker could still occur. Fix each failure before deploying.

## What the gate checks

| Check | Env / condition | Failure message |
|-------|-----------------|-----------------|
| **verify-prod-env** | DB migrations applied (via `check_applied_migrations` RPC) | "verify-prod-env FAILED (migrations or env)" |
| Stripe secret | `STRIPE_SECRET_KEY` set, not placeholder | "Set STRIPE_SECRET_KEY (no placeholders)." |
| Stripe webhook | `STRIPE_WEBHOOK_SECRET` set, length ≥ 20, not placeholder | "Set STRIPE_WEBHOOK_SECRET (no placeholders)." |
| OAuth base URL (prod/launch) | `NODE_ENV=production` or `LAUNCH=1` → `NEXT_PUBLIC_APP_URL` required, https, non-localhost | "Set NEXT_PUBLIC_APP_URL in production/launch." / "NEXT_PUBLIC_APP_URL must be https and non-localhost." |
| Plan mapping | At least one of `STRIPE_PRICE_PRO` / `STRIPE_PRO_PRICE_ID` and `STRIPE_PRICE_ELITE` / `STRIPE_ELITE_PRICE_ID` | "Set STRIPE_PRICE_PRO (or STRIPE_PRO_PRICE_ID) and/or STRIPE_PRICE_ELITE for plan mapping." |

## Migrations (must be applied)

Run `supabase db push` or `psql $DATABASE_URL -f supabase/migrations/XXX.sql` for: 092, 098, 101, 102, 105, 106, 107, 108, 109, 110. The gate runs `verify-prod-env` which calls `check_applied_migrations()` RPC.

## Stripe plan verification (manual)

1. Stripe Dashboard → Products → confirm Pro/Elite Price IDs match env (`STRIPE_PRICE_PRO`, `STRIPE_PRICE_ELITE`).
2. After checkout, `/pricing/success` calls `POST /api/billing/refresh-plan` with `session_id`; plan unlocks immediately.
3. Webhook `checkout.session.completed` and `customer.subscription.updated` upsert `user_subscriptions`. Unknown priceId never downgrades.

## How to fix each failure

- **STRIPE_SECRET_KEY / STRIPE_WEBHOOK_SECRET**  
  In Vercel (or your host): Project → Settings → Environment Variables. Add `STRIPE_SECRET_KEY` (e.g. `sk_live_...` or `sk_test_...`) and `STRIPE_WEBHOOK_SECRET` (e.g. `whsec_...`) from Stripe Dashboard. Do not use values containing `your-` or `placeholder`.

- **NEXT_PUBLIC_APP_URL**  
  Set to your production URL, e.g. `https://app.example.com`. No trailing slash. Must be `https://` and must not contain `localhost`. Required when `NODE_ENV=production` or `LAUNCH=1`.

- **Plan mapping**  
  Set `STRIPE_PRICE_PRO` or `STRIPE_PRO_PRICE_ID` to your Stripe Price ID for Pro, and `STRIPE_PRICE_ELITE` or `STRIPE_ELITE_PRICE_ID` for Elite (so webhook and refresh-plan can map price → plan).

## Exact env vars needed (summary)

- `STRIPE_SECRET_KEY` — Stripe secret key
- `STRIPE_WEBHOOK_SECRET` — Stripe webhook signing secret
- `NEXT_PUBLIC_APP_URL` — Production app URL (https, non-localhost) when launching
- `STRIPE_PRICE_PRO` or `STRIPE_PRO_PRICE_ID` — Pro plan Stripe Price ID
- `STRIPE_PRICE_ELITE` or `STRIPE_ELITE_PRICE_ID` — Elite plan Stripe Price ID (optional if you only offer Pro)

## Stream heartbeat

The gate does **not** call the execution stream (that would require auth and a running server). Stream heartbeat (≤ 2s) and `still_working` after 8s are enforced by code and tested in CI; post-deploy smoke can hit `/api/healthz` and `/api/readyz`.

## Run locally

```bash
npx tsx scripts/assert-launch-blockers-green.ts
```

Exit 0 = all checks passed; exit 1 = one or more actionable lines printed to stderr.
