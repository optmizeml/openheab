# Step 5: Test Purchase Flow

## Current Status

✅ **Step 1**: Secret Key - Complete
✅ **Step 2**: Create Product - Complete
✅ **Step 3**: Update Database - Complete
✅ **Step 4**: Configure Webhook - Complete
🔄 **Step 5**: Test Purchase Flow - **Next!**

---

## Test Purchase Flow - Complete Guide

### Prerequisites

- ✅ Dev server running (`npm run dev`)
- ✅ Webhook listener running (if testing locally)
- ✅ User account created in app
- ✅ Webhook secret configured in `.env.local`

---

## Test 1: Basic Purchase Flow

### Step 1: Sign Up / Login

1. **Navigate to**: `http://localhost:3000/auth/login`
2. **Sign up** (if new user) or **Login** (if existing)
3. **Complete onboarding** if required

### Step 2: Navigate to Settings

1. **Go to**: `http://localhost:3000/settings`
2. **Find**: Subscription section
3. **Should see**: "Free Plan" with upgrade option

### Step 3: Initiate Upgrade

1. **Click**: "Upgrade to Pro" button
2. **Should redirect**: To Stripe Checkout
3. **URL should be**: Stripe hosted checkout page

### Step 4: Complete Purchase with Test Card

**Use Stripe Test Card**:
- **Card Number**: `4242 4242 4242 4242`
- **Expiry**: Any future date (e.g., `12/34`)
- **CVC**: Any 3 digits (e.g., `123`)
- **ZIP**: Any 5 digits (e.g., `12345`)

**Complete checkout**:
- Fill in card details
- Click "Subscribe" or "Pay"
- Should redirect back to: `/settings?success=true`

### Step 5: Verify Subscription Created

**Check Database**:
```sql
SELECT 
  us.user_id,
  us.plan_id,
  us.status,
  us.stripe_customer_id,
  us.stripe_subscription_id,
  us.current_period_end,
  us.cancel_at_period_end
FROM user_subscriptions us
WHERE us.user_id = 'your-user-id'
LIMIT 1;
```

**Expected Results**:
- `plan_id` = `'pro'`
- `status` = `'active'` or `'trialing'`
- `stripe_customer_id` = Starts with `cus_`
- `stripe_subscription_id` = Starts with `sub_`
- `current_period_end` = Future date
- `cancel_at_period_end` = `false`

### Step 6: Verify Entitlements

**Test Entitlements Function**:
```sql
SELECT * FROM resolve_user_entitlements('your-user-id'::UUID);
```

**Expected Results**:
- `effective_plan_id` = `'pro'`
- `max_runs_per_day` = `NULL` (unlimited)
- `max_actions_per_run` = `25`
- `max_sends_per_run` = `10`
- `autopilot_modes` = Contains `'full_autopilot'`

### Step 7: Verify Pro Limits Active

**Check if Pro limits are enforced**:

1. **Go to**: `http://localhost:3000/home`
2. **Check**: Subscription plan displayed (should show "Pro")
3. **Check**: Run count limits (should show unlimited)

**Test Orchestrator Run**:
- Run orchestrator multiple times
- Should NOT hit daily limit
- Should allow unlimited runs

---

## Test 2: Payment Failure Flow

### Step 1: Use Declining Test Card

**Stripe Test Card for Declines**:
- **Card Number**: `4000 0000 0000 0002`
- **Expiry**: Any future date
- **CVC**: Any 3 digits
- **ZIP**: Any 5 digits

### Step 2: Attempt Purchase

1. **Try to upgrade** with declining card
2. **Should show**: Payment error from Stripe
3. **Checkout should fail** before completing

### Step 3: Verify Status (Alternative Test)

**If you have an existing subscription**, simulate payment failure:
```bash
# In Stripe Dashboard, trigger payment failure for test subscription
# Or use Stripe CLI:
stripe trigger invoice.payment_failed
```

**Check Database**:
```sql
SELECT status FROM user_subscriptions 
WHERE user_id = 'your-user-id';
```

**Expected**: `status` = `'past_due'` (after webhook processes)

---

## Test 3: Webhook Processing

### Step 1: Check Webhook Events

**Verify webhook received and processed**:
```sql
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

**Expected**:
- Events from purchase flow
- `processed` = `true`
- `error_message` = `NULL` (for successful events)

### Step 2: Test Webhook Idempotency

**Send same event twice**:
```bash
# Trigger same event twice
stripe trigger checkout.session.completed
stripe trigger checkout.session.completed
```

**Verify in database**:
```sql
SELECT 
  event_id,
  COUNT(*) as count,
  processed
FROM stripe_events
WHERE event_type = 'checkout.session.completed'
GROUP BY event_id, processed;
```

**Expected**: Same event processed only once ✅

---

## Test 4: Cancel Flow

### Step 1: Cancel Subscription

**Via Stripe Dashboard**:
1. Go to: Stripe Dashboard → Customers → Select customer
2. Find subscription
3. Click "Cancel subscription"
4. Confirm cancellation

**OR via Stripe CLI**:
```bash
# Get subscription ID from database first
stripe subscriptions cancel sub_xxxxx
```

### Step 2: Verify Cancellation

**Check Database**:
```sql
SELECT 
  status,
  cancel_at_period_end,
  current_period_end
FROM user_subscriptions
WHERE user_id = 'your-user-id';
```

**Expected**:
- `status` = `'canceled'`
- `cancel_at_period_end` = `true`
- `current_period_end` = Future date (should retain Pro until then)

### Step 3: Verify Entitlements After Cancel

**Test entitlements**:
```sql
SELECT * FROM resolve_user_entitlements('your-user-id'::UUID);
```

**Expected** (if before period_end):
- `effective_plan_id` = `'pro'` (still Pro until period_end)
- `isCanceledAtPeriodEnd` = `true`

**Expected** (if after period_end):
- `effective_plan_id` = `'free'` (downgraded to Free)

---

## Test 5: Billing Portal

### Step 1: Access Billing Portal

1. **Go to**: `http://localhost:3000/settings`
2. **Click**: "Manage Billing" button
3. **Should redirect**: To Stripe Customer Portal

### Step 2: Test Portal Functions

**In Stripe Customer Portal**:
- View subscription details
- Update payment method
- Cancel subscription
- Reactivate subscription
- View invoices

### Step 3: Verify Return URL

**After closing portal**:
- Should redirect back to: `/settings`
- Should show updated subscription status

---

## Test 6: Settings Page Display

### Step 1: Check Subscription Section

**Go to**: `http://localhost:3000/settings`

**Verify displays**:
- ✅ Current plan name (Free/Pro)
- ✅ Plan status badge (Active/Trialing/Past Due/Canceled)
- ✅ Plan limits (runs, actions, sends)
- ✅ Renewal/End date
- ✅ Appropriate CTAs (Manage Billing, Fix Payment, Reactivate)

### Step 2: Test Status-Specific UI

**Active Subscription**:
- Shows "Active" badge
- Shows renewal date
- Shows "Manage Billing" button

**Past Due Subscription**:
- Shows "Past Due" badge
- Shows warning message
- Shows "Fix Payment" button

**Canceled Subscription**:
- Shows "Canceled" badge
- Shows end date
- Shows "Reactivate" button (if past period_end)

---

## Verification Checklist

- [ ] Purchase flow works end-to-end
- [ ] Subscription created in database
- [ ] Stripe customer and subscription IDs set
- [ ] Entitlements resolve correctly (Pro limits)
- [ ] Webhook events processed successfully
- [ ] Webhook idempotency verified
- [ ] Payment failure handled correctly
- [ ] Cancel flow works correctly
- [ ] Billing portal accessible
- [ ] Settings page displays all states correctly
- [ ] Pro limits enforced server-side
- [ ] Free limits enforced after downgrade

---

## Troubleshooting

### Purchase Doesn't Work

**Check**:
- Stripe secret key is set correctly
- Price ID is set in database
- Checkout endpoint is accessible
- Browser console for errors

### Webhook Not Processing

**Check**:
- Webhook secret matches
- Dev server is running
- Webhook listener is running (for local testing)
- Database connection working

### Subscription Not Updating

**Check**:
- Webhook received (check `stripe_events` table)
- Event processed successfully
- User has `stripe_customer_id` set
- Check error logs

---

## Next Steps

After purchase flow testing:

1. ✅ **Step 6**: Set up cron job
2. ✅ **Step 7**: Complete verification
3. ✅ **Production**: Deploy and test in production

---

**Ready?** Follow the tests above to verify your purchase flow works correctly!
