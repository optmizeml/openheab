# Launch Monetization Checklist

Env vars and verification steps for production-ready pricing, trial, and billing enforcement.

---

## Environment variables

### Stripe

- **STRIPE_SECRET_KEY** — Stripe API secret (required for checkout, portal, webhook).
- **STRIPE_WEBHOOK_SECRET** — Webhook signing secret (required in production; webhook returns 503 if missing).
- **STRIPE_PRO_PRICE_ID** — Stripe Price ID for Pro plan (create in Stripe Dashboard → Products → Pro → Add price).
- **STRIPE_ELITE_PRICE_ID** — Stripe Price ID for Elite plan (optional).
- **NEXT_PUBLIC_APP_URL** — Base URL for success/cancel redirects (e.g. `https://app.example.com`).

### App

- **NEXT_PUBLIC_STRIPE_PRO_PRICE_ID** — Optional; used by pricing page for display.

---

## Verification steps

### 1. Stripe Dashboard

- [ ] Create Products: Pro, Elite (if used).
- [ ] Create recurring Prices; copy Price IDs into env.
- [ ] Webhooks: add endpoint `https://<your-domain>/api/stripe/webhook`, events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`.
- [ ] Copy webhook signing secret into `STRIPE_WEBHOOK_SECRET`.

### 2. Database

- [ ] `user_subscriptions`: `plan_id`, `stripe_customer_id`, `stripe_subscription_id`, `status`, `current_period_start`, `current_period_end`, `cancel_at_period_end`.
- [ ] `credits_ledger`: `user_id`, `amount`, `reason`, `reference_id`, `created_at`.
- [ ] `stripe_events`: idempotency (event_id, processed).
- [ ] Migrations applied: `007_beta_launch.sql`, `008_billing_hardening.sql`, `042_credits_ledger.sql`.

### 3. Execution gate

- [ ] **Before run:** `checkExecutionAllowed(userId, selectedAction)` is called at the start of `executeGoalPipeline`. If `!allowed`, run emits `upgrade_required` and pauses (WAITING_ON_USER); no step runs.
- [ ] **After run:** `recordRunUsage(userId, runId, goalId, selectedAction)` is called on `execution_completed`; credits deducted in `credits_ledger`.

### 4. Upgrade UX

- [ ] When limit hit: OS panel shows WAITING_ON_USER with "You've hit your limit. Upgrade to continue.", primary **Upgrade**, secondary **Not now**.
- [ ] Upgrade opens `/pricing` or Stripe Checkout (create-checkout-plan).
- [ ] Billing portal: `/api/stripe/create-portal` requires auth; returns 401 if no user.

### 5. Trial

- [ ] Checkout session uses `subscription_data.trial_period_days: 7`.
- [ ] Webhook handles `status: 'trialing'`; `user_subscriptions.status` and `plan_id` updated so Pro/Elite entitlements apply during trial.

### 6. CI

- [ ] `tests/billing/usage-enforcement.test.ts` — credits cost and caps.
- [ ] `tests/billing/launch-monetization.test.ts` — free blocked on browser/connector, upgrade CTA, portal auth, webhook updates DB.
- [ ] Run: `npx tsx scripts/run-ci-core.ts` (includes billing tests).

---

## Files reference

| Area            | Path |
|-----------------|------|
| Execution gate  | `lib/billing/execution-gate.ts` |
| Plans / credits | `lib/billing/plans.ts`, `lib/billing/credits.ts` |
| Checkout (trial)| `app/api/stripe/create-checkout-plan/route.ts` |
| Portal          | `app/api/stripe/create-portal/route.ts` |
| Webhook         | `app/api/stripe/webhook/route.ts` |
| Engine gate     | `lib/executeos/engine.ts` (start of `executeGoalPipeline`) |
| Usage on done   | `lib/executeos/engine.ts` (on `execution_completed`) |
| UI upgrade      | `lib/executeos/ui-state.ts`, `components/executeos/os-panel.tsx` |
| Pricing doc     | `docs/PRICING_AND_TRIAL.md` |
