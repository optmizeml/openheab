# Step 4: Configure Webhook - Ready to Proceed

## ✅ Prerequisites Met

- ✅ Stripe account created
- ✅ Secret key added to `.env.local`
- ✅ Product created in Stripe
- ✅ Price ID set in database

## 🚀 Next Action: Set Up Webhook

### Quick Start (Local Testing)

**1. Install Stripe CLI** (if not installed):
```bash
brew install stripe/stripe-cli/stripe
```

**2. Login to Stripe**:
```bash
stripe login
```
This opens your browser to authenticate.

**3. Start Dev Server** (Terminal 1):
```bash
npm run dev
```
Keep this running - server must be on port 3000.

**4. Start Webhook Listener** (Terminal 2):
```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

**5. Copy Webhook Secret**:
- You'll see: `Ready. Your webhook signing secret is whsec_xxxxx`
- Copy the entire secret (starts with `whsec_`)
- Add to `.env.local`:
  ```bash
  STRIPE_WEBHOOK_SECRET=whsec_your-secret-here
  ```

**6. Test Webhook**:
```bash
# In Terminal 3
stripe trigger checkout.session.completed
```

**7. Verify**:
```bash
# Check configuration
./scripts/check-stripe-config.sh

# Should show:
# ✅ STRIPE_WEBHOOK_SECRET: Set
```

### Verify Webhook Received

**Check Database**:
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

**Expected**: Should see test event with `processed = true`

## 📚 Detailed Guide

For complete instructions, see:
- `WEBHOOK_SETUP.md` - Complete webhook setup guide
- `STRIPE_QUICK_SETUP.md` - Quick reference

## ⚠️ Troubleshooting

**Webhook not receiving events?**
- Check dev server is running on port 3000
- Check webhook listener is running
- Verify `STRIPE_WEBHOOK_SECRET` matches output from `stripe listen`

**Events not processing?**
- Check database: `SELECT * FROM stripe_events WHERE processed = false`
- Check server logs for errors
- Verify webhook secret matches

## Next Steps After Webhook

Once webhook is configured:

1. ✅ **Step 5**: Test purchase flow
2. ✅ **Step 6**: Set up cron job
3. ✅ **Step 7**: Complete verification

---

**Ready?** Start with installing Stripe CLI if you haven't already!
