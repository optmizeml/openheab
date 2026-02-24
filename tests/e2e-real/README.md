# Real Services E2E Tests

These tests run **only** when `REAL_SERVICES=1`. They are **skipped by default** in CI gating.

**Requirements:**
- Real Supabase project (staging)
- Real OAuth app (staging)
- Real Gmail + Calendar (staging account)
- Stripe test mode (webhooks in test)

**Run:** `REAL_SERVICES=1 npx tsx scripts/run-real-services.ts`

Do not set `REAL_SERVICES=1` in CI unless you have configured staging secrets.
