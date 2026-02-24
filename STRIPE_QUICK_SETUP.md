# Stripe Quick Setup - Continue Here

## Current Status

✅ You have: 
- Stripe Publishable Key (`pk_live_...`)
- Stripe Secret Key (`sk_live_...`)

## Quick Setup: Add Keys to .env.local

**Option 1: Use helper script** (recommended):
```bash
./add-stripe-keys.sh
```

**Option 2: Manual**:
1. Create/edit `.env.local` in project root
2. Add:
   ```bash
   STRIPE_SECRET_KEY=sk_live_xxxxx
   NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_xxxxx
   ```

**Verify**:
```bash
./scripts/check-stripe-config.sh
```

## Next Steps (In Order)

### Step 1: Get Secret Key (2 minutes)

1. **In Stripe Dashboard**:
   - Go to: Developers → API keys
   - Under "Secret key", click **"Reveal live key"**
   - Copy the key (starts with `sk_live_`)

2. **Add to `.env.local`**:
   ```bash
   STRIPE_SECRET_KEY=sk_live_your-secret-key-here
   ```

3. **Verify**:
   ```bash
   ./scripts/check-stripe-config.sh
   ```
   Should show: ✅ STRIPE_SECRET_KEY: Set (Live Mode)

---

### Step 2: Create Pro Subscription Product (5 minutes)

1. **Create Product**:
   - Dashboard → Products → **Add product**
   - Name: `Pro Plan`
   - Description: `Unlimited orchestrator runs, 25 actions/run, 10 sends/run, Full Autopilot`

2. **Set Pricing**:
   - Pricing model: **Recurring**
   - Price: Enter amount (e.g., `$29` or `$299`)
   - Billing period: **Monthly** or **Annual**
   - Click **"Save product"**

3. **Copy Price ID**:
   - After saving, you'll see the Price ID
   - It starts with `price_` (e.g., `price_1ABC123xyz`)
   - **Save this** - you'll need it next!

---

### Step 3: Update Database with Price ID (2 minutes)

**Run this SQL in Supabase SQL Editor:**

```sql
-- Replace 'price_xxxxx' with your actual Price ID from Step 2
UPDATE subscription_plans 
SET stripe_price_id = 'price_xxxxx'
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

### Step 4: Configure Webhook (10 minutes)

📚 **Complete Guide**: See `WEBHOOK_SETUP.md` for detailed instructions

**Quick Steps:**

#### Option A: Local Testing (Development)

1. **Install Stripe CLI** (if not installed):
   ```bash
   brew install stripe/stripe-cli/stripe
   ```

2. **Login**:
   ```bash
   stripe login
   ```

3. **Start Dev Server** (in one terminal):
   ```bash
   npm run dev
   ```

4. **Forward Webhooks** (in another terminal):
   ```bash
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   ```

5. **Copy Webhook Secret**:
   - The command will output: `Ready. Your webhook signing secret is whsec_xxxxx`
   - Copy the secret (starts with `whsec_`)
   - Add to `.env.local`: `STRIPE_WEBHOOK_SECRET=whsec_xxxxx`

6. **Test** (in another terminal):
   ```bash
   ./test-webhook-quick.sh
   # or manually:
   stripe trigger checkout.session.completed
   ```

#### Option B: Production Webhook

1. **Create Endpoint**:
   - Dashboard → Developers → Webhooks → **Add endpoint**
   - Endpoint URL: `https://your-domain.com/api/stripe/webhook`
   - Description: `Billing webhook handler`

2. **Select Events** (Select all):
   - ✅ `checkout.session.completed`
   - ✅ `customer.subscription.created`
   - ✅ `customer.subscription.updated`
   - ✅ `customer.subscription.deleted`
   - ✅ `invoice.paid`
   - ✅ `invoice.payment_failed`

3. **Copy Signing Secret**:
   - Click on the webhook endpoint
   - Click **"Reveal"** next to "Signing secret"
   - Copy (starts with `whsec_`)
   - Add to production env: `STRIPE_WEBHOOK_SECRET=whsec_xxxxx`

**Verify**:
```bash
./scripts/check-stripe-config.sh
```

Should show: ✅ STRIPE_WEBHOOK_SECRET: Set

---

### Step 5: Test Everything (10 minutes)

#### Test 1: Webhook Receives Events

1. **Start Webhook Listener** (if testing locally):
   ```bash
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   ```

2. **Trigger Test Event**:
   ```bash
   stripe trigger checkout.session.completed
   ```

3. **Verify in Database**:
   ```sql
   SELECT event_id, event_type, processed, created_at
   FROM stripe_events
   ORDER BY created_at DESC
   LIMIT 5;
   ```
   Should show the test event with `processed = true`

#### Test 2: Purchase Flow

1. **Sign up/Login** to your app
2. **Go to Settings** → Subscription
3. **Click "Upgrade to Pro"**
4. **Use Test Card**: `4242 4242 4242 4242`
   - Expiry: `12/34`
   - CVC: `123`
   - ZIP: `12345`
5. **Complete Checkout**
6. **Verify Subscription**:
   ```sql
   SELECT 
     us.user_id,
     us.plan_id,
     us.status,
     us.stripe_customer_id,
     us.stripe_subscription_id
   FROM user_subscriptions us
   WHERE us.user_id = 'your-user-id'
   LIMIT 1;
   ```
   Should show: `plan_id = 'pro'`, `status = 'active'`

7. **Verify Entitlements**:
   ```sql
   SELECT * FROM resolve_user_entitlements('your-user-id'::UUID);
   ```
   Should show: `effective_plan_id = 'pro'`, `max_runs_per_day = null` (unlimited)

---

### Step 6: Set Up Cron Job (5 minutes)

1. **Generate CRON_SECRET**:
   ```bash
   openssl rand -hex 32
   ```

2. **Add to `.env.local`** (and production):
   ```bash
   CRON_SECRET=your-generated-secret-here
   ```

3. **Configure Reconciliation Job**:
   - **Endpoint**: `POST /api/cron/reconcile-subscriptions`
   - **Headers**: `Authorization: Bearer <CRON_SECRET>`
   - **Schedule**: Daily at 2 AM UTC
   - **Platform**: Use Vercel Cron, cron-job.org, or system cron

---

## Quick Verification Checklist

Run this to check your progress:

```bash
# Check configuration
./scripts/check-stripe-config.sh

# Should show:
# ✅ STRIPE_SECRET_KEY: Set
# ✅ STRIPE_WEBHOOK_SECRET: Set
# ✅ Stripe CLI: Installed
```

**Database Check:**
```sql
-- Verify Price ID is set
SELECT id, name, stripe_price_id FROM subscription_plans WHERE id = 'pro';

-- Should show stripe_price_id is not NULL
```

---

## Troubleshooting

### Secret Key Not Working?
- Make sure you copied the full key (starts with `sk_live_` or `sk_test_`)
- Check for extra spaces in `.env.local`
- Restart dev server after adding to `.env.local`

### Webhook Not Receiving Events?
- Check `STRIPE_WEBHOOK_SECRET` matches Stripe dashboard
- Verify endpoint URL is correct
- Check server logs for errors
- Verify `stripe_events` table has entries

### Price ID Not Found?
- Make sure you copied the full Price ID (starts with `price_`)
- Verify UPDATE query ran successfully
- Check: `SELECT stripe_price_id FROM subscription_plans WHERE id = 'pro';`

---

## What's Next?

After completing all steps:

1. ✅ **Test Complete Flow** - See `BILLING_VERIFICATION.md`
2. ✅ **Monitor Webhooks** - Check `stripe_events` table
3. ✅ **Go Live** - Follow `GO_LIVE_CHECKLIST.md`

---

**Current Step**: Start with Step 1 (Get Secret Key) above! 🔑
