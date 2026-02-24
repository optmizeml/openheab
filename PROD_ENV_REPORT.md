# Production Environment Report

Generated: 2026-02-24T22:55:23.379Z

## OAuth redirect (computed)

OAuth redirect computed as: https://app.example.com/api/auth/google/callback

## Checklist

- ❌ **Required env vars** — Missing or placeholder: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
- ✅ **NEXT_PUBLIC_* required** — All set
- ❌ **Stripe publishable key** — Set STRIPE_PUBLISHABLE_KEY or NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
- ✅ **OAuth redirect URI** — Computed: https://app.example.com/api/auth/google/callback
- ❌ **Sentry DSN** — Set SENTRY_DSN or NEXT_PUBLIC_SENTRY_DSN for production
- ✅ **SerpAPI / Search API (optional)** — Not set; search features may be limited
- ✅ **Supabase migrations** — 298 migration files present
- ✅ **Required migrations (execution_runs, user_preferences, run_waits)** — 092, 098, 101, 102 present
- ✅ **Recommended migrations (identity, marketplace, skill_recipes)** — 090, 040, 091 present
- ❌ **Migrations applied in DB** — check_applied_migrations failed: TypeError: fetch failed. Apply migration 099 first.
- ✅ **Supabase RLS (verify in dashboard)** — Manually verify RLS enabled for key tables (e.g. goals, execution_runs, user_subscriptions)
- ✅ **Health route** — app/api/healthz/route.ts exists

## Summary

**8/12** checks passed.

Fix failed checks before deploying. Re-run: `npm run verify:prod-env`