# Phase 2: Stripe Configuration - Progress Tracker

## Current Status

### ✅ Completed Steps

1. **Migration Complete** - `008_billing_hardening.sql` applied
2. **Secret Key** - Added to `.env.local`: `sk_live_...`
3. **Publishable Key** - Added to `.env.local`: `pk_live_...`
4. **Product Created** - Pro Plan created in Stripe
5. **Price ID** - Received: `price_1SpzKYR3pC3Nnd1UNWA4CqQ4`
6. **Database Updated** - Price ID set in `subscription_plans` table

### 🔄 Next Steps (In Order)

#### Step 4: Configure Webhook ⏳

**Option A: Local Testing (Recommended)**
- [ ] Install Stripe CLI: `brew install stripe/stripe-cli/stripe`
- [ ] Login: `stripe login`
- [ ] Start dev server: `npm run dev`
- [ ] Start webhook listener: `stripe listen --forward-to localhost:3000/api/stripe/webhook`
- [ ] Copy webhook secret (whsec_...)
- [ ] Add to `.env.local`: `STRIPE_WEBHOOK_SECRET=whsec_...`
- [ ] Test: `stripe trigger checkout.session.completed`
- [ ] Verify in database: Check `stripe_events` table

**Option B: Production Webhook**
- [ ] Create endpoint in Stripe Dashboard
- [ ] Set URL: `https://your-domain.com/api/stripe/webhook`
- [ ] Select all 6 required events
- [ ] Copy signing secret
- [ ] Add to production environment

#### Step 5: Test Purchase Flow

- [ ] Sign up/login to app
- [ ] Navigate to Settings → Subscription
- [ ] Click "Upgrade to Pro"
- [ ] Use test card: `4242 4242 4242 4242`
- [ ] Complete checkout
- [ ] Verify subscription in database
- [ ] Verify entitlements resolve correctly
- [ ] Test Pro limits are enforced

#### Step 6: Set Up Cron Job

- [ ] Generate CRON_SECRET: `openssl rand -hex 32`
- [ ] Add to `.env.local`: `CRON_SECRET=...`
- [ ] Configure reconciliation job (daily at 2 AM UTC)
- [ ] Test endpoint manually (optional)

#### Step 7: Complete Verification

- [ ] Run full test checklist: `BILLING_VERIFICATION.md`
- [ ] Test webhook idempotency
- [ ] Test subscription state transitions
- [ ] Test reconciliation job
- [ ] Verify all limits enforce correctly

---

## Quick Commands

```bash
# Check configuration status
./scripts/check-stripe-config.sh

# Test webhook locally (after setup)
./test-webhook-quick.sh

# Verify Price ID in database
# Run verify-price-id.sql in Supabase
```

## Documentation

- **Webhook Setup**: `WEBHOOK_SETUP.md`
- **Quick Setup**: `STRIPE_QUICK_SETUP.md`
- **Full Guide**: `STRIPE_SETUP_GUIDE.md`
- **Verification**: `BILLING_VERIFICATION.md`

---

**Current Focus**: Step 4 - Configure Webhook

**Next Action**: Install Stripe CLI and set up local webhook testing
