# Billing Verification

Checklist and steps to verify pricing, checkout, webhook, and ledger in production.

---

## Stripe Dashboard checklist

- [ ] **Products & prices:** Create products for Pro and Elite; create recurring Price(s); copy Price IDs.
- [ ] **Env:** Set `STRIPE_PRICE_PRO` and/or `STRIPE_PRO_PRICE_ID` (Pro price ID). Set `STRIPE_PRICE_ELITE` and/or `STRIPE_ELITE_PRICE_ID` (Elite price ID).
- [ ] **Webhook:** Add endpoint `https://<your-domain>/api/stripe/webhook`. Subscribe to:
  - `checkout.session.completed`
  - `customer.subscription.created`
  - `customer.subscription.updated`
  - `customer.subscription.deleted`
  - `invoice.paid`
  - `invoice.payment_failed`
- [ ] Copy **Signing secret** into `STRIPE_WEBHOOK_SECRET`.
- [ ] **Customers:** Ensure test/live mode matches env (no live keys in test).

---

## Test card flow

1. Open `/pricing`; click **Start trial** (Pro).
2. Use Stripe test card `4242 4242 4242 4242`, any future expiry, any CVC.
3. Complete checkout; expect redirect to app with `?upgraded=pro`.
4. In Stripe Dashboard → Customers, confirm customer created and subscription has status `trialing` (or `active`).
5. In app: **Account** (or **Manage billing**) should show current plan (Pro), status, renewal date.
6. **Manage billing** opens Stripe Billing Portal; cancel or update payment method there.

---

## Webhook verification

1. **Stripe Dashboard → Webhooks → your endpoint → Send test webhook.** Send `customer.subscription.updated` (or `checkout.session.completed`).
2. Confirm endpoint returns **200** and no 4xx/5xx.
3. In DB, check `user_subscriptions`: `plan_id` should be `free` | `pro` | `elite`; `status` and `current_period_end` updated.
4. Check `stripe_events`: event stored with `processed = true` after success.

---

## DB rows verification

- **user_subscriptions:** One row per user; columns `plan_id`, `status`, `current_period_start`, `current_period_end`, `stripe_customer_id`, `stripe_subscription_id`.
- **credits_ledger:** Rows with negative `amount` for run usage (after execution_completed).
- **execution_events:** Optional `billing_write_failed` info events if ledger write failed (diagnostic only).

---

## Execution gate

- Free user: content (create_content, research) allowed; browser and connector runs blocked with upgrade CTA.
- Pro/Elite: within credits and runsPerDay, execution allowed.
- After N billing write failures in 5 minutes (per user), gate blocks with "Billing temporarily unavailable" and Retry CTA (circuit breaker).

---

## Post-checkout plan refresh (launch blocker fix)

- Checkout **success_url** is `/pricing/success?session_id={CHECKOUT_SESSION_ID}`.
- **`/pricing/success`** page calls **`POST /api/billing/refresh-plan`** with `{ session_id }` so the plan is updated immediately even if the webhook hasn’t run yet.
- **`POST /api/billing/refresh-plan`** (auth required) fetches Stripe subscription by `stripe_customer_id` or by checkout `session_id`, upserts `user_subscriptions`, and returns `{ planId, planTier, status }`.

## Files

| Area           | Path |
|----------------|------|
| Plan mapping   | `lib/billing/plan-entitlements.ts` |
| Refresh plan   | `lib/billing/refresh-plan.ts`, `app/api/billing/refresh-plan/route.ts` |
| Pricing success| `app/pricing/success/page.tsx` |
| Execution gate | `lib/billing/execution-gate.ts` |
| Circuit breaker| `lib/billing/billing-circuit.ts` |
| Checkout       | `app/api/stripe/create-checkout-plan/route.ts` |
| Portal         | `app/api/stripe/create-portal/route.ts` |
| Webhook        | `app/api/stripe/webhook/route.ts` |
