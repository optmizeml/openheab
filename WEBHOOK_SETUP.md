# Webhook Configuration Guide - Step 4

## Current Status

✅ **Step 1**: Secret Key - Complete
✅ **Step 2**: Create Product - Complete  
✅ **Step 3**: Update Database - Complete (Price ID set)
🔄 **Step 4**: Configure Webhook - **Next!**

---

## Option A: Local Testing (Recommended for Development)

### Install Stripe CLI

**macOS:**
```bash
brew install stripe/stripe-cli/stripe
```

**Other platforms:**
See [Stripe CLI docs](https://stripe.com/docs/stripe-cli)

### Login to Stripe

```bash
stripe login
```

This will open your browser to authenticate.

### Forward Webhooks Locally

1. **Start your dev server** (in one terminal):
   ```bash
   npm run dev
   ```

2. **Start webhook listener** (in another terminal):
   ```bash
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   ```

3. **Copy the webhook secret**:
   - You'll see output like: `Ready. Your webhook signing secret is whsec_xxxxx`
   - Copy the secret (starts with `whsec_`)
   - Add to `.env.local`:
     ```bash
     STRIPE_WEBHOOK_SECRET=whsec_your-secret-here
     ```

### Test Webhook

**In another terminal**, trigger a test event:
```bash
stripe trigger checkout.session.completed
```

**Verify in database:**
```sql
SELECT event_id, event_type, processed, created_at
FROM stripe_events
ORDER BY created_at DESC
LIMIT 5;
```

Should show the test event with `processed = true` ✅

---

## Option B: Production Webhook

### Create Webhook Endpoint

1. **Go to Stripe Dashboard**:
   - Developers → Webhooks → **Add endpoint**

2. **Set Endpoint URL**:
   ```
   https://digi-runner.com/api/stripe/webhook
   ```
   Replace `your-domain.com` with your actual domain

3. **Description** (optional):
   ```
   Billing webhook handler
   ```

### Select Events

**Select all of these events** (required):
- ✅ `checkout.session.completed`
- ✅ `customer.subscription.created`
- ✅ `customer.subscription.updated`
- ✅ `customer.subscription.deleted`
- ✅ `invoice.paid`
- ✅ `invoice.payment_failed`

### Get Signing Secret

1. **After creating the endpoint**, click on it
2. **Click "Reveal"** next to "Signing secret"
3. **Copy the secret** (starts with `whsec_`)
4. **Add to production environment**:
   ```bash
   STRIPE_WEBHOOK_SECRET=whsec_your-production-secret
   ```

---

## Add Webhook Secret to .env.local

### Manual

Edit `.env.local` and add:
```bash
STRIPE_WEBHOOK_SECRET=whsec_your-secret-here
```

### Or use command line

```bash
# For local testing (from stripe listen output)
echo "STRIPE_WEBHOOK_SECRET=whsec_xxxxx" >> .env.local

# For production (from Stripe Dashboard)
echo "STRIPE_WEBHOOK_SECRET=whsec_xxxxx" >> .env.local
```

---

## Verify Webhook Configuration

### Check Configuration

```bash
./scripts/check-stripe-config.sh
```

**Expected output:**
```
✅ STRIPE_SECRET_KEY: Set (Live Mode)
✅ STRIPE_WEBHOOK_SECRET: Set
✅ Stripe CLI: Installed
```

### Test Webhook (Local)

1. **Start dev server**:
   ```bash
   npm run dev
   ```

2. **Start webhook listener**:
   ```bash
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   ```

3. **Trigger test event**:
   ```bash
   stripe trigger checkout.session.completed
   ```

4. **Check logs**:
   - Dev server should show webhook received
   - Webhook listener should show event forwarded

5. **Verify in database**:
   ```sql
   SELECT 
     event_id,
     event_type,
     processed,
     error_message,
     created_at
   FROM stripe_events
   ORDER BY created_at DESC
   LIMIT 5;
   ```
   
   Should show:
   - `event_type = 'checkout.session.completed'`
   - `processed = true`
   - `error_message = NULL`

---

## Troubleshooting

### Webhook Not Receiving Events?

**Local:**
- Check dev server is running on port 3000
- Check webhook listener is running
- Verify `STRIPE_WEBHOOK_SECRET` matches the one from `stripe listen`

**Production:**
- Verify endpoint URL is accessible
- Check server logs for errors
- Verify `STRIPE_WEBHOOK_SECRET` matches Stripe Dashboard

### Events Not Processing?

**Check database:**
```sql
SELECT 
  event_id,
  event_type,
  processed,
  error_message
FROM stripe_events
WHERE processed = false
ORDER BY created_at DESC
LIMIT 10;
```

**Common issues:**
- Webhook secret mismatch
- Event handler error (check `error_message`)
- Database connection issue

### Test Events Don't Match Real Events?

Stripe CLI test events are simplified. Test with a real purchase flow for complete testing.

---

## Next Steps

After webhook is configured:

1. ✅ **Test Purchase Flow**: Follow `STRIPE_QUICK_SETUP.md` → Step 5
2. ✅ **Set Up Cron Job**: Follow `STRIPE_QUICK_SETUP.md` → Step 6
3. ✅ **Complete Testing**: Follow `BILLING_VERIFICATION.md`

---

## Quick Reference

**Local Testing:**
```bash
# Terminal 1: Dev server
npm run dev

# Terminal 2: Webhook listener
stripe listen --forward-to localhost:3000/api/stripe/webhook

# Terminal 3: Trigger test
stripe trigger checkout.session.completed
```

**Verify:**
```bash
./scripts/check-stripe-config.sh
```

---

**Ready?** Choose Option A (Local) or Option B (Production) above!
