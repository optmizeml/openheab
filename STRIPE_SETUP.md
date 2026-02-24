# Stripe Setup Guide for Plan Upgrades

This guide walks you through setting up Stripe for PRO and ELITE plan upgrades in ExecuteOS.

## Prerequisites

- Stripe account (sign up at [stripe.com](https://stripe.com))
- Supabase project with migration `015_user_plans.sql` applied
- Environment variables configured

## Step 1: Create Stripe Products and Prices

### 1.1 Create PRO Plan Product

1. Go to Stripe Dashboard → **Products**
2. Click **"Add product"**
3. Fill in:
   - **Name:** `PRO Plan`
   - **Description:** `100 emails/day, 50 executions/day, Full features`
4. Click **"Add pricing"**
5. Set pricing:
   - **Price:** Your PRO price (e.g., `$29`)
   - **Billing period:** Monthly (or Annual)
   - Click **"Save product"**
6. **Copy the Price ID** (starts with `price_`)
   - Example: `price_1ABC123xyz`
   - Add to `.env.local`: `STRIPE_PRO_PRICE_ID=price_1ABC123xyz`

### 1.2 Create ELITE Plan Product

1. Repeat steps above for ELITE plan:
   - **Name:** `ELITE Plan`
   - **Description:** `1000 emails/day, 500 executions/day, Unlimited features`
   - **Price:** Your ELITE price (e.g., `$99`)
2. **Copy the Price ID**
   - Add to `.env.local`: `STRIPE_ELITE_PRICE_ID=price_1DEF456abc`

## Step 2: Configure Webhook

### 2.1 Create Webhook Endpoint

1. Go to Stripe Dashboard → **Developers** → **Webhooks**
2. Click **"Add endpoint"**
3. Fill in:
   - **Endpoint URL:** `https://your-domain.com/api/stripe/webhook`
   - **Description:** `ExecuteOS Plan Updates`
4. Select events to listen to:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
5. Click **"Add endpoint"**

### 2.2 Get Webhook Secret

1. After creating the endpoint, click on it
2. Find **"Signing secret"**
3. Click **"Reveal"** and copy the secret
4. Add to `.env.local`: `STRIPE_WEBHOOK_SECRET=whsec_xxxxx`

### 2.3 Test Webhook (Optional)

1. In webhook endpoint page, click **"Send test webhook"**
2. Select event type: `checkout.session.completed`
3. Verify webhook is received (check server logs)

## Step 3: Configure Environment Variables

Add to `.env.local`:

```bash
# Stripe
STRIPE_SECRET_KEY=sk_test_xxxxx  # or sk_live_xxxxx for production
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_xxxxx  # optional
STRIPE_WEBHOOK_SECRET=whsec_xxxxx
STRIPE_PRO_PRICE_ID=price_xxxxx
STRIPE_ELITE_PRICE_ID=price_xxxxx
```

## Step 4: Run Database Migration

1. Open Supabase Dashboard → **SQL Editor**
2. Copy contents of `supabase/migrations/015_user_plans.sql`
3. Paste and run
4. Verify tables created:
   - `user_plans`
   - `daily_execution_counts`

## Step 5: Test Plan Upgrades

### 5.1 Test FREE Plan Caps

1. Create a new user (defaults to FREE)
2. Start a GET_CLIENTS goal
3. Send 10 emails (FREE cap)
4. **Expected:** 11th email should pause execution with "Upgrade to continue" CTA

### 5.2 Test PRO Upgrade

1. Click "Upgrade to PRO" on goal page
2. Complete Stripe Checkout (use test card: `4242 4242 4242 4242`)
3. **Expected:** 
   - Webhook updates `user_plans` table
   - User can now send up to 100 emails/day
   - Goal resumes execution

### 5.3 Test ELITE Upgrade

1. Click "Upgrade to ELITE" on goal page
2. Complete Stripe Checkout
3. **Expected:**
   - User can now send up to 1000 emails/day
   - User can execute up to 500 actions/day

## Step 6: Verify Webhook Updates

After successful checkout, verify:

1. **Check `user_plans` table:**
   ```sql
   SELECT * FROM user_plans WHERE user_id = 'your-user-id';
   ```
   - Should show `plan_tier = 'PRO'` or `'ELITE'`
   - Caps should be updated

2. **Check `user_subscriptions` table:**
   ```sql
   SELECT * FROM user_subscriptions WHERE user_id = 'your-user-id';
   ```
   - Should show `stripe_subscription_id`
   - Should show `status = 'active'`

## Troubleshooting

### Webhook Not Receiving Events

1. **Check webhook URL is correct:**
   - Must be publicly accessible
   - Must use HTTPS (not HTTP)
   - Must match exactly (no trailing slashes)

2. **Check webhook secret:**
   - Must match `STRIPE_WEBHOOK_SECRET` in `.env.local`
   - Webhook signature verification will fail if mismatch

3. **Check Stripe logs:**
   - Dashboard → **Developers** → **Webhooks** → Click endpoint → **"Logs"**
   - Look for error responses (4xx/5xx)

### Plan Not Updating After Checkout

1. **Check webhook is processing:**
   - Look for `checkout.session.completed` event in webhook logs
   - Check server logs for webhook processing

2. **Check database:**
   - Verify `user_plans` table has correct `plan_tier`
   - Verify `updateUserPlan()` function is called

3. **Check price IDs:**
   - Verify `STRIPE_PRO_PRICE_ID` and `STRIPE_ELITE_PRICE_ID` match Stripe dashboard
   - Price IDs are case-sensitive

### Caps Not Enforcing

1. **Check execution-policy.ts:**
   - Verify `canExecuteEmail()` and `canExecuteAction()` are called
   - Check policy decision includes `upgradeRequired: true`

2. **Check daily counts:**
   ```sql
   SELECT * FROM daily_execution_counts 
   WHERE user_id = 'your-user-id' 
   AND execution_date = CURRENT_DATE;
   ```
   - Verify counts are incrementing
   - Verify counts match plan caps

## Production Checklist

Before going live:

- [ ] Switch Stripe to **Live Mode**
- [ ] Update environment variables with live keys
- [ ] Update webhook URL to production domain
- [ ] Test checkout flow end-to-end
- [ ] Verify webhook signature verification works
- [ ] Set up webhook monitoring/alerts
- [ ] Test plan downgrade (subscription cancellation)
- [ ] Test plan upgrade (FREE → PRO → ELITE)

## Plan Tiers Summary

| Tier | Daily Email Cap | Daily Exec Cap | Price |
|------|----------------|----------------|-------|
| FREE | 10 | 5 | $0 |
| PRO  | 100 | 50 | $29/month |
| ELITE | 1000 | 500 | $99/month |

## Support

For issues:
1. Check Stripe Dashboard → **Developers** → **Logs**
2. Check server logs for webhook processing
3. Verify database migrations applied
4. Test with Stripe test mode first
