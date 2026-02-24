# Plan Caps Setup - Quick Start

Follow these steps to enable plan-based execution caps and Stripe upgrades.

## Step 1: Run Database Migration

### Option A: Via Supabase Dashboard (Recommended)

1. **Open Supabase Dashboard**
   - Go to your project → **SQL Editor**

2. **Copy Migration SQL**
   - Open: `supabase/migrations/015_user_plans.sql`
   - Copy all contents

3. **Paste and Run**
   - Paste into SQL Editor
   - Click **"Run"** or press `Cmd+Enter` (Mac) / `Ctrl+Enter` (Windows)
   - Wait for "Success" message

4. **Verify Tables Created**
   ```sql
   -- Check user_plans table
   SELECT * FROM user_plans LIMIT 1;
   
   -- Check daily_execution_counts table
   SELECT * FROM daily_execution_counts LIMIT 1;
   
   -- Check RPC functions exist
   SELECT routine_name 
   FROM information_schema.routines 
   WHERE routine_schema = 'public' 
   AND routine_name IN ('get_user_plan', 'get_daily_execution_count', 'increment_email_count', 'increment_exec_count');
   ```

### Option B: Via Supabase CLI

```bash
# If you have Supabase CLI installed
supabase migration up
```

## Step 2: Configure Stripe

### 2.1 Create Stripe Account (if needed)

1. Sign up at [stripe.com](https://stripe.com)
2. Use **Test Mode** for development (toggle in top right)

### 2.2 Get API Keys

1. Dashboard → **Developers** → **API keys**
2. Copy **Secret key** (starts with `sk_test_`)
3. Copy **Publishable key** (starts with `pk_test_`) - optional

### 2.3 Create Products and Prices

#### PRO Plan:
1. Dashboard → **Products** → **Add product**
2. Name: `PRO Plan`
3. Description: `100 emails/day, 50 executions/day`
4. Add pricing: `$29/month` (or your price)
5. **Copy Price ID** (starts with `price_`)

#### ELITE Plan:
1. Repeat for ELITE: `$99/month` (or your price)
2. **Copy Price ID**

### 2.4 Set Up Webhook

1. Dashboard → **Developers** → **Webhooks** → **Add endpoint**
2. Endpoint URL: `https://your-domain.com/api/stripe/webhook`
   - For local dev: Use [Stripe CLI](https://stripe.com/docs/stripe-cli) or ngrok
3. Select events:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
4. **Copy Signing secret** (starts with `whsec_`)

### 2.5 Test Webhook Locally (Optional)

```bash
# Install Stripe CLI
brew install stripe/stripe-cli/stripe

# Login
stripe login

# Forward webhooks to local server
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

## Step 3: Set Environment Variables

Add to `.env.local`:

```bash
# Stripe
STRIPE_SECRET_KEY=sk_test_xxxxx
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_xxxxx  # optional
STRIPE_WEBHOOK_SECRET=whsec_xxxxx
STRIPE_PRO_PRICE_ID=price_xxxxx
STRIPE_ELITE_PRICE_ID=price_xxxxx

# App URL (for Stripe redirects)
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

**Important:**
- Use `sk_test_` and `pk_test_` for development
- Use `sk_live_` and `pk_live_` for production
- Never commit `.env.local` to git

## Step 4: Verify Setup

### 4.1 Test Database Functions

Run in Supabase SQL Editor:

```sql
-- Test get_user_plan (should return FREE defaults)
SELECT * FROM get_user_plan('00000000-0000-0000-0000-000000000000'::uuid);

-- Test get_daily_execution_count
SELECT * FROM get_daily_execution_count('00000000-0000-0000-0000-000000000000'::uuid);
```

### 4.2 Test Plan Caps

1. **Start dev server:**
   ```bash
   npm run dev
   ```

2. **Create a test user** (or use existing)

3. **Start GET_CLIENTS goal:**
   - Should default to FREE plan
   - Try sending 11 emails (should hit cap at 10)

4. **Check execution:**
   - Goal should pause at 11th email
   - Should see "Upgrade to continue" card
   - Should see `upgrade_required` event in timeline

### 4.3 Test Upgrade Flow

1. **Click "Upgrade to PRO"** on goal page
2. **Complete Stripe Checkout:**
   - Use test card: `4242 4242 4242 4242`
   - Any future expiry date
   - Any CVC
   - Any ZIP
3. **Verify:**
   - Webhook processes subscription
   - `user_plans` table updated to PRO
   - Goal resumes execution
   - Can now send up to 100 emails/day

## Troubleshooting

### Migration Errors

**Error: "relation already exists"**
- Tables already created - this is fine
- Migration uses `IF NOT EXISTS` - safe to re-run

**Error: "function already exists"**
- Functions already created - this is fine
- Migration uses `CREATE OR REPLACE` - safe to re-run

### Stripe Webhook Not Working

1. **Check webhook URL:**
   - Must be publicly accessible (use ngrok for local)
   - Must use HTTPS (not HTTP)
   - Must match exactly

2. **Check webhook secret:**
   - Must match `STRIPE_WEBHOOK_SECRET` in `.env.local`
   - Check Stripe Dashboard → Webhooks → Endpoint → Signing secret

3. **Check webhook logs:**
   - Stripe Dashboard → Webhooks → Endpoint → Logs
   - Look for error responses

### Caps Not Enforcing

1. **Check user plan:**
   ```sql
   SELECT * FROM user_plans WHERE user_id = 'your-user-id';
   ```
   - Should show `plan_tier = 'FREE'` if not upgraded

2. **Check daily counts:**
   ```sql
   SELECT * FROM daily_execution_counts 
   WHERE user_id = 'your-user-id' 
   AND execution_date = CURRENT_DATE;
   ```
   - Should increment with each execution

3. **Check execution policy:**
   - Verify `canExecuteEmail()` / `canExecuteAction()` are called
   - Check server logs for cap check results

### Plan Not Updating After Checkout

1. **Check webhook received:**
   - Stripe Dashboard → Webhooks → Logs
   - Look for `checkout.session.completed` event

2. **Check server logs:**
   - Look for webhook processing errors
   - Verify `updateUserPlan()` is called

3. **Check database:**
   ```sql
   SELECT * FROM user_plans WHERE user_id = 'your-user-id';
   ```
   - Should show updated `plan_tier` and caps

## Production Checklist

Before going live:

- [ ] Switch Stripe to **Live Mode**
- [ ] Update environment variables with live keys
- [ ] Update webhook URL to production domain
- [ ] Test checkout flow end-to-end
- [ ] Verify webhook signature verification
- [ ] Set up webhook monitoring/alerts
- [ ] Test plan downgrade (cancellation)
- [ ] Test plan upgrade (FREE → PRO → ELITE)

## Support

For issues:
1. Check Stripe Dashboard → **Developers** → **Logs**
2. Check server logs for webhook processing
3. Verify database migrations applied
4. Test with Stripe test mode first

---

**Next:** Once setup is complete, test the full flow:
1. Create goal as FREE user
2. Hit email cap (10 emails)
3. Upgrade to PRO
4. Continue execution (up to 100 emails/day)
