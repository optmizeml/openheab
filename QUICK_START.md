# Quick Start Guide

## 🚀 Getting Started (5 Minutes)

### 1. Install Dependencies
```bash
npm install
```

### 2. Set Up Environment Variables
Copy `.env.example` to `.env.local` and fill in:
- Supabase credentials
- OpenAI API key
- Google OAuth credentials
- Stripe credentials (for billing)

### 3. Run Database Migrations
In Supabase Dashboard → SQL Editor, run migrations in order:
1. `001_initial_schema.sql`
2. `002_reliability_and_observability.sql`
3. `003_action_model_updates.sql`
4. `005_confidence_scoring.sql`
5. `006_idempotency_and_locks.sql`
6. `007_beta_launch.sql`
7. `008_billing_hardening.sql`

Verify migration: Run `scripts/verify-migration.sql`

### 4. Start Development Server
```bash
npm run dev
```

Visit `http://localhost:3000`

## 💳 Stripe Setup (For Billing)

### Quick Setup
1. **Create Stripe Account**: [stripe.com](https://stripe.com)
2. **Get API Keys**: Dashboard → Developers → API keys
3. **Create Pro Product**: Dashboard → Products → Add product (recurring subscription)
4. **Update Database**:
   ```sql
   UPDATE subscription_plans 
   SET stripe_price_id = 'price_xxxxx' 
   WHERE id = 'pro';
   ```
5. **Configure Webhook**: Dashboard → Developers → Webhooks
   - Endpoint: `https://your-domain.com/api/stripe/webhook`
   - Events: See README.md → Stripe Setup

### Test Locally
```bash
# Install Stripe CLI
brew install stripe/stripe-cli/stripe

# Login
stripe login

# Forward webhooks to local server
./scripts/test-webhook-local.sh

# In another terminal, trigger test events
stripe trigger checkout.session.completed
```

## 🧪 Testing

### Run Tests
```bash
# Unit tests
npm run test

# E2E tests (requires test environment)
npm run test:e2e
```

### Test Billing Flow
1. Sign up as new user
2. Go to Settings → Subscription
3. Click "Upgrade to Pro"
4. Use test card: `4242 4242 4242 4242`
5. Verify webhook processed
6. Verify Pro limits active

## 📋 Verification Checklist

- [ ] All migrations run successfully
- [ ] Stripe webhook configured
- [ ] Test purchase works
- [ ] Test cancel works
- [ ] Webhook idempotency verified
- [ ] Reconciliation job configured

See `BILLING_VERIFICATION.md` for complete checklist.

## 🆘 Troubleshooting

**Webhook not working?**
- Check `STRIPE_WEBHOOK_SECRET` matches Stripe dashboard
- Verify endpoint is accessible
- Check `stripe_events` table for errors

**Subscription not updating?**
- Run reconciliation: `POST /api/cron/reconcile-subscriptions`
- Check webhook logs in Stripe dashboard
- Verify event stored in `stripe_events` table

**Migration errors?**
- Check Supabase logs
- Verify all previous migrations applied
- Run `scripts/verify-migration.sql`

## 📚 Documentation

- **Setup**: `README.md`
- **Deployment**: `GO_LIVE_CHECKLIST.md`
- **Billing**: `BILLING_VERIFICATION.md`
- **Monitoring**: `MONITORING.md`
- **Beta Launch**: `BETA_LAUNCH_IMPLEMENTATION.md`
- **Billing Hardening**: `BILLING_HARDENING_SUMMARY.md`

---

**Ready to launch!** 🎉
