# Phase 2 Summary - Stripe Configuration

## What You've Done So Far

✅ **Migration Complete**: Database ready with `stripe_events` table and functions
✅ **Stripe Account**: You have publishable key (`pk_live_...`)

## What's Next (In Order)

### 🔑 Step 1: Get Secret Key (2 min)
- Stripe Dashboard → Developers → API keys → Reveal secret key
- Add to `.env.local`: `STRIPE_SECRET_KEY=sk_live_xxxxx`

### 💳 Step 2: Create Product (5 min)
- Dashboard → Products → Add product
- Create "Pro Plan" with recurring pricing
- Copy Price ID (`price_...`)

### 💾 Step 3: Update Database (2 min)
```sql
UPDATE subscription_plans SET stripe_price_id = 'price_xxxxx' WHERE id = 'pro';
```

### 🔗 Step 4: Configure Webhook (10 min)
- Local: `stripe listen --forward-to localhost:3000/api/stripe/webhook`
- Production: Create endpoint in Stripe Dashboard
- Copy webhook secret → Add to `.env.local`

### 🧪 Step 5: Test (10 min)
- Test webhook receives events
- Test purchase flow end-to-end
- Verify subscription in database

### ⏰ Step 6: Cron Job (5 min)
- Generate `CRON_SECRET`
- Configure reconciliation job

## Quick Reference

**Check Status:**
```bash
./scripts/check-stripe-config.sh
```

**Detailed Guides:**
- Quick setup: `STRIPE_QUICK_SETUP.md`
- Complete guide: `STRIPE_SETUP_GUIDE.md`
- Checklist: `PHASE_2_CHECKLIST.md`

**Next:** Start with Step 1 above! 🔑
