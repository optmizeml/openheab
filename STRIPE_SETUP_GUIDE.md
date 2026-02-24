# Stripe Setup Guide - Step by Step

## Phase 2: Configure Stripe for Billing

### Prerequisites
- ✅ Migration `008_billing_hardening.sql` completed
- ✅ Database verified (stripe_events table and functions exist)

---

## Step 1: Create Stripe Account (5 minutes)

1. **Sign up for Stripe**
   - Go to [stripe.com](https://stripe.com)
   - Click "Start now" or "Sign in"
   - Complete account setup
   - **Use Test Mode** for development (toggle in top right)

2. **Get API Keys**
   - Dashboard → Developers → API keys
   - **Secret key** (REQUIRED): Click "Reveal test key" or "Reveal live key"
     - Copy the key (starts with `sk_test_` or `sk_live_`)
     - Add to `.env.local`: `STRIPE_SECRET_KEY=sk_test_xxxxx`
   - **Publishable key** (Optional): Copy if you have it
     - Starts with `pk_test_` or `pk_live_`
     - Add to `.env.local`: `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_xxxxx`
     - Note: Not required for current server-side implementation, but good to have
   
   ⚠️ **Important**: 
   - Use **Test Mode** (`sk_test_`, `pk_test_`) for development
   - Use **Live Mode** (`sk_live_`, `pk_live_`) only for production
   - Your current key appears to be LIVE - switch to test mode for development!

---

## Step 2: Create Pro Subscription Product (5 minutes)

1. **Create Product**
   - Dashboard → Products → Add product
   - Name: `Pro Plan`
   - Description: `Unlimited orchestrator runs, 25 actions/run, 10 sends/run, Full Autopilot`

2. **Set Pricing**
   - Pricing model: **Recurring**
   - Price: Enter your price (e.g., `$29/month` or `$299/year`)
   - Billing period: Monthly or Annual
   - Click "Save product"

3. **Copy Price ID**
   - After creating, you'll see the Price ID
   - It starts with `price_` (e.g., `price_1ABC123xyz`)
   - **Save this** - you'll need it next

---

## Step 3: Update Database with Price ID (2 minutes)

Run this SQL in Supabase SQL Editor:

```sql
-- Update Pro plan with Stripe Price ID
UPDATE subscription_plans 
SET stripe_price_id = 'price_xxxxx'  -- Replace with your actual Price ID
WHERE id = 'pro';

-- Verify it was updated
SELECT id, name, stripe_price_id 
FROM subscription_plans 
WHERE id = 'pro';
```

**Expected Result:**
```
id  | name | stripe_price_id
----|------|-----------------
pro | Pro  | price_xxxxx
```

---

## Step 4: Configure Webhook Endpoint (10 minutes)

### For Local Testing (Development)

1. **Install Stripe CLI**
   ```bash
   # macOS
   brew install stripe/stripe-cli/stripe
   
   # Or see: https://stripe.com/docs/stripe-cli
   ```

2. **Login to Stripe**
   ```bash
   stripe login
   ```

3. **Forward Webhooks Locally**
   ```bash
   # Start your dev server first (npm run dev)
   # Then in another terminal:
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   ```
   
   This will give you a webhook signing secret (starts with `whsec_`)
   - Copy this secret
   - Add to `.env.local`: `STRIPE_WEBHOOK_SECRET=whsec_xxxxx`

### For Production

1. **Create Webhook Endpoint**
   - Dashboard → Developers → Webhooks → Add endpoint
   - Endpoint URL: `https://your-domain.com/api/stripe/webhook`
   - Description: `Billing webhook handler`

2. **Select Events** (Select all of these):
   - ✅ `checkout.session.completed`
   - ✅ `customer.subscription.created`
   - ✅ `customer.subscription.updated`
   - ✅ `customer.subscription.deleted`
   - ✅ `invoice.paid`
   - ✅ `invoice.payment_failed`

3. **Copy Signing Secret**
   - After creating, click on the webhook endpoint
   - Click "Reveal" next to "Signing secret"
   - Copy the secret (starts with `whsec_`)
   - Add to production environment variables: `STRIPE_WEBHOOK_SECRET=whsec_xxxxx`

---

## Step 5: Test Locally (10 minutes)

### Test 1: Webhook Receives Events

1. **Start Dev Server**
   ```bash
   npm run dev
   ```

2. **Start Webhook Listener** (in another terminal)
   ```bash
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   ```

3. **Trigger Test Event**
   ```bash
   # In another terminal
   stripe trigger checkout.session.completed
   ```

4. **Verify in Database**
   ```sql
   -- Check if event was stored
   SELECT event_id, event_type, processed, created_at
   FROM stripe_events
   ORDER BY created_at DESC
   LIMIT 5;
   ```

### Test 2: Purchase Flow

1. **Sign up/Login** to your app
2. **Go to Settings** → Subscription
3. **Click "Upgrade to Pro"**
4. **Use Test Card**: `4242 4242 4242 4242`
   - Expiry: Any future date (e.g., `12/34`)
   - CVC: Any 3 digits (e.g., `123`)
   - ZIP: Any 5 digits (e.g., `12345`)

5. **Complete Checkout**
   - Should redirect to Settings with success message

6. **Verify Subscription Created**
   ```sql
   -- Check user subscription
   SELECT 
     us.user_id,
     us.plan_id,
     us.status,
     us.stripe_customer_id,
     us.stripe_subscription_id,
     us.current_period_end
   FROM user_subscriptions us
   WHERE us.user_id = 'your-user-id'
   LIMIT 1;
   ```

7. **Verify Entitlements**
   ```sql
   -- Test entitlements function
   SELECT * FROM resolve_user_entitlements('your-user-id'::UUID);
   ```
   
   **Expected:** `effective_plan_id = 'pro'`, `max_runs_per_day = null` (unlimited)

### Test 3: Payment Failure

1. **Use Declining Card**: `4000 0000 0000 0002`
2. **Attempt Purchase**
3. **Check Status**
   ```sql
   SELECT status FROM user_subscriptions 
   WHERE user_id = 'your-user-id';
   ```
   
   **Expected:** `status = 'past_due'` (after webhook processes)

---

## Step 6: Set Up Cron Jobs (5 minutes)

### Reconciliation Job

Configure a daily cron job to sync Stripe subscriptions:

**Endpoint:** `POST /api/cron/reconcile-subscriptions`

**Headers:**
```
Authorization: Bearer <CRON_SECRET>
```

**Set CRON_SECRET:**
```bash
# Generate random secret
openssl rand -hex 32

# Add to .env.local (and production)
CRON_SECRET=your-generated-secret-here
```

**Schedule:** Daily at 2 AM UTC

**How to Set Up:**
- **Vercel**: Use [Vercel Cron](https://vercel.com/docs/cron-jobs)
- **Other platforms**: Use cron-job.org, EasyCron, or similar
- **Self-hosted**: Use system cron

**Example Vercel Cron Config** (`vercel.json`):
```json
{
  "crons": [
    {
      "path": "/api/cron/reconcile-subscriptions",
      "schedule": "0 2 * * *"
    }
  ]
}
```

---

## Verification Checklist

After completing all steps, verify:

- [ ] Stripe account created (test mode)
- [ ] API keys added to `.env.local`
- [ ] Pro product created in Stripe
- [ ] Price ID copied
- [ ] Database updated with Price ID
- [ ] Webhook endpoint configured (local or production)
- [ ] Webhook secret added to `.env.local`
- [ ] Test purchase works end-to-end
- [ ] Subscription appears in database
- [ ] Entitlements resolve correctly (Pro limits)
- [ ] Webhook events stored in `stripe_events` table
- [ ] CRON_SECRET set
- [ ] Reconciliation job configured

---

## Troubleshooting

### Webhook Not Receiving Events

**Check:**
1. Webhook endpoint URL is correct
2. `STRIPE_WEBHOOK_SECRET` matches Stripe dashboard
3. Server is running and accessible
4. Check `stripe_events` table for errors

**Debug:**
```sql
-- Check recent webhook events
SELECT 
  event_id,
  event_type,
  processed,
  error_message,
  created_at
FROM stripe_events
ORDER BY created_at DESC
LIMIT 10;
```

### Subscription Not Updating

**Check:**
1. Webhook received (check `stripe_events` table)
2. Event processed successfully (`processed = true`)
3. User has `stripe_customer_id` set
4. Run reconciliation manually:
   ```bash
   curl -X POST https://your-domain.com/api/cron/reconcile-subscriptions \
     -H "Authorization: Bearer $CRON_SECRET"
   ```

### Price ID Not Found

**Check:**
```sql
-- Verify Price ID is set
SELECT id, name, stripe_price_id 
FROM subscription_plans 
WHERE id = 'pro';
```

**Fix:**
```sql
UPDATE subscription_plans 
SET stripe_price_id = 'price_xxxxx' 
WHERE id = 'pro';
```

---

## Next Steps

After Stripe is configured:

1. ✅ **Test Complete Flow** - See `BILLING_VERIFICATION.md`
2. ✅ **Monitor Webhooks** - Check `stripe_events` table regularly
3. ✅ **Set Up Production** - Configure production webhook endpoint
4. ✅ **Go Live** - Follow `GO_LIVE_CHECKLIST.md`

---

**Ready to test?** Start with Step 5 (Test Locally) to verify everything works!
