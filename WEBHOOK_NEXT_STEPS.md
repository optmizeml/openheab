# Webhook Setup - Step by Step

## After Installing Stripe CLI

### Step 1: Install & Login ✅ (You're doing this now)

```bash
# Install
brew install stripe/stripe-cli/stripe

# Login (opens browser)
stripe login
```

### Step 2: Start Dev Server (Terminal 1)

**Open Terminal 1** and run:
```bash
cd "/Users/junior/loveable to cursor"
npm run dev
```

**Keep this running** - the server must be on port 3000.

**Wait for:** `Ready on http://localhost:3000`

### Step 3: Start Webhook Listener (Terminal 2)

**Open Terminal 2** (new terminal) and run:
```bash
cd "/Users/junior/loveable to cursor"
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

**Look for this output:**
```
> Ready! Your webhook signing secret is whsec_xxxxx (^C to quit)
```

**Copy the webhook secret** (the `whsec_xxxxx` part) - you'll need it next!

**Keep this running** - it's forwarding webhooks to your dev server.

### Step 4: Add Webhook Secret to .env.local

**Open `.env.local`** in your project root and add:

```bash
STRIPE_WEBHOOK_SECRET=whsec_your-secret-from-step-3
```

**Important:** 
- Replace `whsec_your-secret-from-step-3` with the actual secret from Step 3
- Save the file

**Restart your dev server** (Terminal 1):
- Press Ctrl+C to stop
- Run `npm run dev` again (so it picks up the new env variable)

### Step 5: Test Webhook (Terminal 3)

**Open Terminal 3** (another new terminal) and run:
```bash
cd "/Users/junior/loveable to cursor"
stripe trigger checkout.session.completed
```

**What you should see:**
- Terminal 2 (webhook listener): Shows event received
- Terminal 1 (dev server): Shows webhook processed
- Terminal 3: Shows event triggered

### Step 6: Verify in Database

**In Supabase SQL Editor**, run:
```sql
SELECT 
  event_id,
  event_type,
  processed,
  created_at
FROM stripe_events
ORDER BY created_at DESC
LIMIT 5;
```

**Expected:** Should see test event with `processed = true` ✅

### Step 7: Verify Configuration

**In Terminal 3**, run:
```bash
./scripts/check-stripe-config.sh
```

**Expected output:**
```
✅ STRIPE_SECRET_KEY: Set (Live Mode)
✅ STRIPE_WEBHOOK_SECRET: Set
✅ Stripe CLI: Installed
```

## Quick Command Reference

```bash
# Terminal 1: Dev Server
npm run dev

# Terminal 2: Webhook Listener
stripe listen --forward-to localhost:3000/api/stripe/webhook

# Terminal 3: Test Events
stripe trigger checkout.session.completed
stripe trigger customer.subscription.updated
stripe trigger invoice.payment_failed

# Verify
./scripts/check-stripe-config.sh
```

## Troubleshooting

**Webhook not receiving events?**
- Make sure dev server is running on port 3000
- Make sure webhook listener is running
- Check that `STRIPE_WEBHOOK_SECRET` in `.env.local` matches the one from `stripe listen`
- Restart dev server after adding webhook secret

**Events not processing?**
- Check Terminal 1 (dev server) for errors
- Check database: `SELECT * FROM stripe_events WHERE processed = false`
- Verify webhook endpoint is accessible: `http://localhost:3000/api/stripe/webhook`

**Can't find webhook secret?**
- It's in Terminal 2 output from `stripe listen`
- Starts with `whsec_`
- Format: `whsec_xxxxxxxxxxxxxxxxxxxxxxxxxxxxx`

## Next Steps

Once webhook is working:

1. ✅ **Step 5**: Test purchase flow (see `STRIPE_QUICK_SETUP.md` → Step 5)
2. ✅ **Step 6**: Set up cron job (see `STRIPE_QUICK_SETUP.md` → Step 6)
3. ✅ **Step 7**: Complete verification (see `BILLING_VERIFICATION.md`)

---

**Ready?** Install Stripe CLI, login, then follow Steps 2-7 above!
