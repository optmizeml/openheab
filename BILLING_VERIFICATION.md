# Billing System Verification Checklist

## Pre-Deployment Verification

### Database Migration
- [ ] Run `008_billing_hardening.sql` in Supabase
- [ ] Verify `stripe_events` table created with unique index on `event_id`
- [ ] Verify `resolve_user_entitlements` function exists and works
- [ ] Verify `use_invite_code` function exists
- [ ] Verify all `user_subscriptions` fields exist (status, plan_id, stripe_customer_id, etc.)

### Stripe Configuration
- [ ] Create Pro subscription product in Stripe Dashboard
- [ ] Copy Price ID and update database:
  ```sql
  UPDATE subscription_plans SET stripe_price_id = 'price_xxxxx' WHERE id = 'pro';
  ```
- [ ] Configure webhook endpoint: `https://your-domain.com/api/stripe/webhook`
- [ ] Select all required events (see README)
- [ ] Copy webhook signing secret to `STRIPE_WEBHOOK_SECRET`
- [ ] Test webhook locally with Stripe CLI

### Environment Variables
- [ ] `STRIPE_SECRET_KEY` set (test or live)
- [ ] `STRIPE_WEBHOOK_SECRET` set
- [ ] `CRON_SECRET` set (optional, for reconciliation job)
- [ ] `NEXT_PUBLIC_APP_URL` set correctly

## Test Flows

### 1. Upgrade Flow (Free → Pro)
1. [ ] User on Free plan clicks "Upgrade to Pro"
2. [ ] Stripe checkout session created
3. [ ] User completes payment with test card `4242 4242 4242 4242`
4. [ ] Webhook `checkout.session.completed` received
5. [ ] Event stored in `stripe_events` table
6. [ ] Subscription updated to Pro in database
7. [ ] User can run orchestrator unlimited times
8. [ ] Settings shows Pro plan with correct limits

### 2. Cancel Flow (Pro → Free at Period End)
1. [ ] User cancels subscription in Stripe portal
2. [ ] Webhook `customer.subscription.deleted` received
3. [ ] Subscription status = 'canceled' but plan_id still 'pro'
4. [ ] User retains Pro access until `current_period_end`
5. [ ] Settings shows "Subscription Ending" with end date
6. [ ] After period_end passes, reconciliation downgrades to Free
7. [ ] User limited to 1 run/day

### 3. Payment Failure Flow
1. [ ] Use test card `4000 0000 0000 0002` (declines)
2. [ ] Webhook `invoice.payment_failed` received
3. [ ] Subscription status = 'past_due'
4. [ ] Settings shows "Payment Issue" warning
5. [ ] User still has Pro access during 3-day grace period
6. [ ] After grace period, downgrades to Free
7. [ ] "Fix Payment" button opens Stripe portal

### 4. Payment Recovery Flow
1. [ ] User fixes payment method in Stripe portal
2. [ ] Webhook `invoice.paid` received
3. [ ] Subscription status = 'active'
4. [ ] Warning removed from Settings
5. [ ] Full Pro access restored

### 5. Webhook Idempotency
1. [ ] Send same webhook event twice
2. [ ] First delivery processes normally
3. [ ] Second delivery returns 200 with "Already processed"
4. [ ] No duplicate subscription updates
5. [ ] Event marked as `processed: true` in database

### 6. Reconciliation Job
1. [ ] Manually modify subscription in database (e.g., change status)
2. [ ] Run `/api/cron/reconcile-subscriptions`
3. [ ] Job fetches current state from Stripe
4. [ ] Local database synced with Stripe
5. [ ] Mismatches repaired

### 7. Entitlements Resolution
1. [ ] Free user: `effectivePlanId = 'free'`, limits enforced
2. [ ] Active Pro: `effectivePlanId = 'pro'`, unlimited runs
3. [ ] Canceled Pro (before period_end): `effectivePlanId = 'pro'`
4. [ ] Canceled Pro (after period_end): `effectivePlanId = 'free'`
5. [ ] Past due (within grace): `effectivePlanId = 'pro'`
6. [ ] Past due (after grace): `effectivePlanId = 'free'`

### 8. Invite Code Security
1. [ ] Generate invite code via `/admin/invites`
2. [ ] Use code during signup
3. [ ] Code marked as used atomically
4. [ ] Attempting to use same code again fails
5. [ ] Race condition: two signups with same code → only one succeeds

### 9. Admin Protection
1. [ ] Non-admin user tries to access `/admin/invites`
2. [ ] Redirected to `/home`
3. [ ] Only users in `ADMIN_EMAILS` can access
4. [ ] Server-side check (not client-side)

## Monitoring

### Key Metrics to Watch
- [ ] Webhook success rate (should be > 99%)
- [ ] Duplicate webhook events (should be 0 after idempotency)
- [ ] Subscription mismatches (reconciliation should fix)
- [ ] Payment failures (track past_due count)
- [ ] Upgrade conversion rate
- [ ] Churn rate (canceled subscriptions)

### Database Queries for Monitoring

```sql
-- Check webhook processing
SELECT event_type, processed, COUNT(*) 
FROM stripe_events 
WHERE created_at > NOW() - INTERVAL '24 hours'
GROUP BY event_type, processed;

-- Check subscription states
SELECT status, COUNT(*) 
FROM user_subscriptions 
GROUP BY status;

-- Find mismatches (subscriptions that need reconciliation)
SELECT us.user_id, us.status, us.plan_id, us.stripe_subscription_id
FROM user_subscriptions us
WHERE us.stripe_subscription_id IS NOT NULL
  AND us.status NOT IN ('active', 'trialing', 'canceled', 'past_due', 'unpaid');

-- Check invite code usage
SELECT code, current_uses, max_uses, used_at
FROM beta_invite_codes
ORDER BY created_at DESC
LIMIT 20;
```

## Common Issues & Fixes

### Webhook Not Processing
- Check `STRIPE_WEBHOOK_SECRET` matches Stripe dashboard
- Verify webhook endpoint is accessible
- Check `stripe_events` table for error messages
- Verify signature verification is working

### Subscription Not Updating
- Check webhook logs in Stripe dashboard
- Verify event stored in `stripe_events` table
- Check if event marked as processed
- Run reconciliation job manually

### User Stuck in Wrong Plan
- Run reconciliation job: `POST /api/cron/reconcile-subscriptions`
- Check `resolve_user_entitlements` function output
- Verify subscription status in database matches Stripe
- Manually sync if needed (last resort)

### Invite Code Not Working
- Verify `use_invite_code` function exists
- Check code hasn't expired
- Verify `current_uses < max_uses`
- Check for race conditions (should be atomic)

---

**Status**: Ready for production deployment ✅
