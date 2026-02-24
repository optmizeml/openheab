# Stripe Keys Setup Guide

## Keys You Have

✅ **Publishable Key (Public)**: `pk_live_51Spc8ZR3pC3Nnd1UwugCtfcWMZ1v4tFhJqtJhMHsFJvbgVaaNtYHhkAf3miIqntcLrUyXXe4rRO1GRW3oJww1Huz00DvedUQi1`

⚠️ **Note**: This is a **LIVE** key (not test mode). For development, use test keys.

## What You Need

### For Server-Side Operations (Required)

You need the **Secret Key** (starts with `sk_live_` or `sk_test_`):

1. **Get Secret Key**:
   - Stripe Dashboard → Developers → API keys
   - Under "Secret key", click "Reveal test key" or "Reveal live key"
   - Copy the key (starts with `sk_live_` or `sk_test_`)

2. **Add to `.env.local`**:
   ```bash
   STRIPE_SECRET_KEY=sk_live_xxxxx  # or sk_test_xxxxx for development
   ```

### For Client-Side Operations (Optional)

The publishable key is used for client-side Stripe.js, but our current implementation is **server-side only**, so you don't need it in the code.

However, you can save it for future use:
```bash
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_51Spc8ZR3pC3Nnd1UwugCtfcWMZ1v4tFhJqtJhMHsFJvbgVaaNtYHhkAf3miIqntcLrUyXXe4rRO1GRW3oJww1Huz00DvedUQi1
```

## Important: Test vs Live Mode

### Current Key: LIVE Mode ⚠️

Your publishable key starts with `pk_live_`, which means:
- ✅ Real payments will be processed
- ✅ Real money will be charged
- ⚠️ Use carefully - only for production

### For Development (Recommended)

Use **Test Mode** keys:
- Publishable: `pk_test_...`
- Secret: `sk_test_...`
- No real charges
- Safe for testing

**Switch to Test Mode:**
1. Stripe Dashboard → Toggle "Test mode" (top right)
2. Get test keys from Developers → API keys
3. Use test keys in `.env.local` for development

## Environment Variables Setup

### Development (Test Mode)
```bash
# .env.local
STRIPE_SECRET_KEY=sk_test_xxxxx
STRIPE_WEBHOOK_SECRET=whsec_xxxxx  # From webhook endpoint
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_xxxxx  # Optional
```

### Production (Live Mode)
```bash
# Production environment variables
STRIPE_SECRET_KEY=sk_live_xxxxx
STRIPE_WEBHOOK_SECRET=whsec_xxxxx  # From production webhook
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_51Spc8ZR3pC3Nnd1UwugCtfcWMZ1v4tFhJqtJhMHsFJvbgVaaNtYHhkAf3miIqntcLrUyXXe4rRO1GRW3oJww1Huz00DvedUQi1
```

## Next Steps

1. **Get Secret Key**:
   - Go to Stripe Dashboard → Developers → API keys
   - Reveal and copy the Secret key
   - Add to `.env.local`: `STRIPE_SECRET_KEY=sk_live_xxxxx`

2. **Create Webhook**:
   - Dashboard → Developers → Webhooks
   - Create endpoint for `/api/stripe/webhook`
   - Copy webhook signing secret
   - Add to `.env.local`: `STRIPE_WEBHOOK_SECRET=whsec_xxxxx`

3. **Create Product**:
   - Dashboard → Products → Add product
   - Create "Pro Plan" subscription
   - Copy Price ID
   - Update database (see `STRIPE_SETUP_GUIDE.md`)

4. **Verify Configuration**:
   ```bash
   ./scripts/check-stripe-config.sh
   ```

## Security Notes

⚠️ **Never commit secret keys to git!**
- Secret keys go in `.env.local` (already in `.gitignore`)
- Publishable keys are safe to commit (they're public by design)
- Webhook secrets must be kept secret

## Current Implementation

Our billing system uses **server-side only** Stripe integration:
- Checkout sessions created server-side
- Webhooks processed server-side
- No client-side Stripe.js needed

So the publishable key isn't strictly required, but it's good to have for:
- Future client-side features
- Stripe Dashboard reference
- Testing with Stripe CLI

---

**Ready to continue?** Get your secret key and follow `STRIPE_SETUP_GUIDE.md`!
