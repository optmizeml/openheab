# Step 7: Complete Verification

## Current Status

✅ **Step 1-6**: Complete
🔄 **Step 7**: Complete Verification - **Final Step!**

---

## Comprehensive Verification Checklist

### 1. Database Setup ✅

- [ ] Migration `008_billing_hardening.sql` applied
- [ ] `stripe_events` table exists
- [ ] `resolve_user_entitlements()` function exists
- [ ] `use_invite_code()` function exists
- [ ] `user_subscriptions` has all required columns
- [ ] Price ID set in `subscription_plans` table

**Verify**:
```sql
-- Check table exists
SELECT EXISTS (
  SELECT FROM information_schema.tables 
  WHERE table_name = 'stripe_events'
);

-- Check function exists
SELECT proname FROM pg_proc 
WHERE proname = 'resolve_user_entitlements';

-- Check Price ID
SELECT stripe_price_id FROM subscription_plans WHERE id = 'pro';
```

---

### 2. Stripe Configuration ✅

- [ ] Stripe account created
- [ ] API keys added to `.env.local`
- [ ] Pro product created
- [ ] Price ID copied and set in database
- [ ] Webhook endpoint configured (local or production)
- [ ] Webhook secret added to `.env.local`

**Verify**:
```bash
./scripts/check-stripe-config.sh
```

**Expected**:
```
✅ STRIPE_SECRET_KEY: Set
✅ STRIPE_WEBHOOK_SECRET: Set
```

---

### 3. Webhook Idempotency ✅

- [ ] Webhook events stored in `stripe_events` table
- [ ] Duplicate events return 200 without reprocessing
- [ ] Events marked as `processed = true` after success

**Test**:
```bash
# Send same event twice
stripe trigger checkout.session.completed
stripe trigger checkout.session.completed
```

**Verify**:
```sql
SELECT event_id, COUNT(*) as count
FROM stripe_events
GROUP BY event_id
HAVING COUNT(*) > 1;
```

**Expected**: No duplicate processing ✅

---

### 4. Purchase Flow ✅

- [ ] User can initiate upgrade
- [ ] Stripe checkout loads correctly
- [ ] Test card purchase works
- [ ] Subscription created in database
- [ ] User redirected back to settings
- [ ] Subscription status shows "Active"

**Test**:
1. Go to Settings → Upgrade to Pro
2. Use test card: `4242 4242 4242 4242`
3. Complete checkout
4. Verify in database

**Verify**:
```sql
SELECT plan_id, status, stripe_customer_id 
FROM user_subscriptions 
WHERE user_id = 'your-user-id';
```

---

### 5. Entitlements Resolution ✅

- [ ] Free user gets free plan limits
- [ ] Pro user gets pro plan limits
- [ ] Past due user gets grace period (still Pro for 3 days)
- [ ] Canceled user keeps Pro until period_end
- [ ] Canceled user downgrades to Free after period_end

**Test**:
```sql
-- Test for Pro user
SELECT * FROM resolve_user_entitlements('pro-user-id'::UUID);
-- Expected: effective_plan_id = 'pro', unlimited runs

-- Test for Free user
SELECT * FROM resolve_user_entitlements('free-user-id'::UUID);
-- Expected: effective_plan_id = 'free', 1 run/day
```

---

### 6. Subscription State Transitions ✅

- [ ] `checkout.session.completed` → Creates Pro subscription
- [ ] `customer.subscription.updated` → Updates status
- [ ] `customer.subscription.deleted` → Marks as canceled
- [ ] `invoice.paid` → Sets status to active
- [ ] `invoice.payment_failed` → Sets status to past_due

**Test**:
```bash
# Test each event type
stripe trigger checkout.session.completed
stripe trigger customer.subscription.updated
stripe trigger invoice.payment_failed
```

**Verify**:
```sql
SELECT event_type, processed, error_message
FROM stripe_events
ORDER BY created_at DESC
LIMIT 10;
```

---

### 7. Billing Portal ✅

- [ ] "Manage Billing" button accessible
- [ ] Redirects to Stripe Customer Portal
- [ ] Portal shows subscription details
- [ ] Can update payment method
- [ ] Can cancel subscription
- [ ] Returns to settings after closing

**Test**:
1. Settings → Click "Manage Billing"
2. Test portal functions
3. Verify redirect back to settings

---

### 8. Settings Page Display ✅

- [ ] Shows current plan (Free/Pro)
- [ ] Shows status badge (Active/Trialing/Past Due/Canceled)
- [ ] Shows plan limits
- [ ] Shows renewal/end date
- [ ] Shows appropriate CTAs based on status

**Test**:
1. Check Settings page with active subscription
2. Check Settings page with past_due subscription
3. Check Settings page with canceled subscription
4. Check Settings page with free plan

---

### 9. Plan Limits Enforcement ✅

- [ ] Free plan: 1 run/day enforced
- [ ] Pro plan: Unlimited runs allowed
- [ ] Free plan: Max 10 actions/run
- [ ] Pro plan: Max 25 actions/run
- [ ] Free plan: Max 3 sends/run
- [ ] Pro plan: Max 10 sends/run

**Test**:
1. Free user: Run orchestrator twice in one day
   - First run should succeed
   - Second run should be blocked
2. Pro user: Run orchestrator multiple times
   - All runs should succeed

**Verify**:
- Check `orchestrator_run_tracking` table
- Check API responses for limit enforcement

---

### 10. Reconciliation Cron Job ✅

- [ ] CRON_SECRET generated and set
- [ ] Cron job configured (Vercel, external, or system)
- [ ] Manual test successful
- [ ] Cron job runs on schedule
- [ ] Reconciliation updates subscriptions correctly

**Test**:
```bash
curl -X POST https://digi-runner.com/api/cron/reconcile-subscriptions \
  -H "Authorization: Bearer $CRON_SECRET"
```

**Verify**:
- Returns success
- Updates subscriptions in database
- Logs reconciliation activity

---

### 11. Security ✅

- [ ] Server-side entitlements only (no client spoofing)
- [ ] Admin routes protected server-side
- [ ] Webhook signature verification working
- [ ] Invite codes are single-use and atomic

**Test**:
- Try to access `/admin/invites` as non-admin
- Try to spoof plan via client data
- Verify webhook signature is checked

---

### 12. Error Handling ✅

- [ ] Webhook errors logged in `stripe_events` table
- [ ] Failed webhooks have `error_message` set
- [ ] Failed webhooks still return 200 to Stripe
- [ ] No silent failures

**Verify**:
```sql
SELECT event_id, event_type, processed, error_message
FROM stripe_events
WHERE processed = false
ORDER BY created_at DESC
LIMIT 10;
```

---

## Complete Test Scenarios

### Scenario 1: New User Upgrade

1. ✅ Sign up as new user
2. ✅ Navigate to Settings
3. ✅ Click "Upgrade to Pro"
4. ✅ Complete checkout with test card
5. ✅ Verify subscription created
6. ✅ Verify Pro limits active
7. ✅ Verify unlimited runs work

### Scenario 2: Payment Failure Recovery

1. ✅ Simulate payment failure
2. ✅ Verify status set to `past_due`
3. ✅ Verify grace period active (still Pro)
4. ✅ Fix payment in Stripe portal
5. ✅ Verify status returns to `active`
6. ✅ Verify Pro limits still active

### Scenario 3: Cancellation Flow

1. ✅ Cancel subscription via Stripe portal
2. ✅ Verify status set to `canceled`
3. ✅ Verify Pro access retained until period_end
4. ✅ Verify downgrade to Free after period_end
5. ✅ Verify Free limits enforced

### Scenario 4: Reconciliation

1. ✅ Manually modify subscription in database
2. ✅ Run reconciliation job manually
3. ✅ Verify subscription synced from Stripe
4. ✅ Verify mismatches repaired

---

## Final Verification

**Run complete checklist**:
- [ ] All 12 verification categories passed
- [ ] All 4 test scenarios passed
- [ ] No errors in logs
- [ ] All documentation updated

---

## Production Deployment Checklist

Before deploying to production:

- [ ] Production webhook endpoint created
- [ ] Production webhook secret added to environment
- [ ] `NEXT_PUBLIC_APP_URL=https://digi-runner.com` set
- [ ] OAuth redirect URIs updated for production
- [ ] CRON_SECRET set in production environment
- [ ] Cron job configured for production
- [ ] Test purchase flow in production
- [ ] Monitor webhook logs after deployment

---

## Monitoring Checklist

After deployment, monitor daily:

- [ ] Webhook success rate (should be > 99%)
- [ ] Failed webhooks (check `stripe_events` table)
- [ ] Subscription state distribution
- [ ] Reconciliation job runs successfully
- [ ] No duplicate subscriptions
- [ ] No stuck subscriptions

---

**Status**: Complete all verification checks above! ✅

**Next**: Deploy to production and monitor! 🚀
