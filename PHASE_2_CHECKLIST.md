# Phase 2: Stripe Configuration Checklist

## Progress Tracker

Use this checklist to track your Stripe setup progress.

### ✅ Step 1: Get Secret Key
- [ ] Opened Stripe Dashboard → Developers → API keys
- [ ] Revealed Secret key (sk_live_... or sk_test_...)
- [ ] Added to `.env.local`: `STRIPE_SECRET_KEY=sk_xxxxx`
- [ ] Verified: `./scripts/check-stripe-config.sh` shows ✅

### ✅ Step 2: Create Pro Product
- [ ] Created product in Stripe Dashboard
- [ ] Named it "Pro Plan"
- [ ] Set recurring pricing (monthly/annual)
- [ ] Copied Price ID (starts with `price_`)
- [ ] Saved Price ID for next step

### ✅ Step 3: Update Database
- [ ] Opened Supabase SQL Editor
- [ ] Ran: `UPDATE subscription_plans SET stripe_price_id = 'price_xxxxx' WHERE id = 'pro';`
- [ ] Verified: `SELECT stripe_price_id FROM subscription_plans WHERE id = 'pro';`
- [ ] Confirmed Price ID is set (not NULL)

### ✅ Step 4: Configure Webhook
- [ ] **Local Testing**: Installed Stripe CLI
- [ ] **Local Testing**: Ran `stripe listen --forward-to localhost:3000/api/stripe/webhook`
- [ ] **Local Testing**: Copied webhook secret (whsec_...)
- [ ] **OR Production**: Created webhook endpoint in Stripe Dashboard
- [ ] **OR Production**: Selected all 6 required events
- [ ] **OR Production**: Copied webhook signing secret
- [ ] Added to `.env.local`: `STRIPE_WEBHOOK_SECRET=whsec_xxxxx`
- [ ] Verified: `./scripts/check-stripe-config.sh` shows ✅

### ✅ Step 5: Test Webhook
- [ ] Started dev server: `npm run dev`
- [ ] Started webhook listener: `stripe listen --forward-to localhost:3000/api/stripe/webhook`
- [ ] Triggered test event: `stripe trigger checkout.session.completed`
- [ ] Verified event in database:
  ```sql
  SELECT event_id, event_type, processed FROM stripe_events ORDER BY created_at DESC LIMIT 1;
  ```
- [ ] Confirmed `processed = true`

### ✅ Step 6: Test Purchase Flow
- [ ] Signed up/logged in to app
- [ ] Navigated to Settings → Subscription
- [ ] Clicked "Upgrade to Pro"
- [ ] Used test card: `4242 4242 4242 4242`
- [ ] Completed checkout
- [ ] Verified subscription in database:
  ```sql
  SELECT plan_id, status, stripe_customer_id FROM user_subscriptions WHERE user_id = 'your-id';
  ```
- [ ] Confirmed `plan_id = 'pro'` and `status = 'active'`
- [ ] Tested entitlements:
  ```sql
  SELECT * FROM resolve_user_entitlements('your-user-id'::UUID);
  ```
- [ ] Confirmed `effective_plan_id = 'pro'` and unlimited runs

### ✅ Step 7: Set Up Cron Job
- [ ] Generated CRON_SECRET: `openssl rand -hex 32`
- [ ] Added to `.env.local`: `CRON_SECRET=xxxxx`
- [ ] Configured reconciliation job (daily at 2 AM UTC)
- [ ] Tested endpoint manually (optional)

---

## Quick Status Check

Run this command to see current status:
```bash
./scripts/check-stripe-config.sh
```

**Expected Output (when complete):**
```
✅ STRIPE_SECRET_KEY: Set (Live Mode)
✅ STRIPE_WEBHOOK_SECRET: Set
✅ Stripe CLI: Installed
✅ CRON_SECRET: Set
```

---

## Next Phase

After completing all steps:

1. ✅ **Full Testing** - Follow `BILLING_VERIFICATION.md`
2. ✅ **Production Setup** - Configure production webhook
3. ✅ **Go Live** - Follow `GO_LIVE_CHECKLIST.md`

---

## Helpful Commands

```bash
# Check configuration
./scripts/check-stripe-config.sh

# Test webhooks locally
./scripts/test-webhook-local.sh

# Trigger test events
stripe trigger checkout.session.completed
stripe trigger customer.subscription.updated
stripe trigger invoice.payment_failed
```

---

**Current Status**: Start with Step 1 if you haven't completed it yet!
