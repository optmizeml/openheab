# Stripe Webhook Secrets for Plan Caps

## Webhook Secrets Received

You have two webhook secrets. Use them based on your environment:

### Secret 1: `whsec_1kp1JIMNhyx6mtt5u1VLbYJxmkHdQTeV`
- **Recommended for:** Local development / Test mode
- **Use when:** Testing webhooks locally with Stripe CLI or test mode
- **Add to:** `.env.local`

### Secret 2: `whsec_3ZYpghdPtoldhcfEfnz12hli553WEUAP`
- **Recommended for:** Production / Live mode
- **Use when:** Deploying to production
- **Add to:** Production environment variables (Vercel, Railway, etc.)

---

## Quick Setup

### Local Development (.env.local)

```bash
# Stripe
STRIPE_SECRET_KEY=sk_test_xxxxx  # or sk_live_xxxxx
STRIPE_WEBHOOK_SECRET=whsec_1kp1JIMNhyx6mtt5u1VLbYJxmkHdQTeV
STRIPE_PRO_PRICE_ID=price_xxxxx
STRIPE_ELITE_PRICE_ID=price_xxxxx

# App URL
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### Production Environment

```bash
# Stripe
STRIPE_SECRET_KEY=sk_live_xxxxx
STRIPE_WEBHOOK_SECRET=whsec_3ZYpghdPtoldhcfEfnz12hli553WEUAP
STRIPE_PRO_PRICE_ID=price_xxxxx
STRIPE_ELITE_PRICE_ID=price_xxxxx

# App URL
NEXT_PUBLIC_APP_URL=https://your-domain.com
```

---

## How to Determine Which Secret to Use

### Check Stripe Dashboard

1. Go to **Stripe Dashboard** → **Developers** → **Webhooks**
2. Click on each webhook endpoint
3. Check the **"Signing secret"** for each:
   - If it matches `whsec_1kp1JIMNhyx6mtt5u1VLbYJxmkHdQTeV` → Use for local/test
   - If it matches `whsec_3ZYpghdPtoldhcfEfnz12hli553WEUAP` → Use for production

### Check Webhook Endpoint URL

- **Local/Test endpoint:** Usually `http://localhost:3000/api/stripe/webhook` or test domain
- **Production endpoint:** Usually `https://your-domain.com/api/stripe/webhook`

---

## Verify Configuration

### Check Current Setup

```bash
# Check if webhook secret is set
echo $STRIPE_WEBHOOK_SECRET

# Or check .env.local
grep STRIPE_WEBHOOK_SECRET .env.local
```

### Test Webhook (Local)

1. **Start dev server:**
   ```bash
   npm run dev
   ```

2. **Test webhook endpoint:**
   ```bash
   # Using Stripe CLI
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   
   # In another terminal, trigger test event
   stripe trigger checkout.session.completed
   ```

3. **Check server logs:**
   - Should see webhook received
   - Should see signature verification success
   - Should see event processed

### Test Webhook (Production)

1. **Go to Stripe Dashboard** → **Developers** → **Webhooks**
2. Click on your webhook endpoint
3. Click **"Send test webhook"**
4. Select event: `checkout.session.completed`
5. **Check:**
   - Webhook logs show success (200 response)
   - Server logs show event processed
   - Database shows plan updated

---

## Troubleshooting

### "Invalid signature" Error

**Problem:** Webhook signature verification fails

**Solution:**
1. Verify `STRIPE_WEBHOOK_SECRET` matches the secret from Stripe Dashboard
2. Check you're using the correct secret for the environment (test vs live)
3. Ensure secret is copied completely (no extra spaces)

### Webhook Not Receiving Events

**Problem:** Events not reaching your endpoint

**Solution:**
1. **Local:** Ensure `stripe listen` is running and forwarding to correct URL
2. **Production:** Verify webhook endpoint URL is publicly accessible
3. Check webhook endpoint is configured in Stripe Dashboard
4. Verify events are selected in webhook configuration

### Plan Not Updating After Checkout

**Problem:** Checkout succeeds but plan doesn't update

**Solution:**
1. Check webhook logs in Stripe Dashboard
2. Check server logs for webhook processing errors
3. Verify `updateUserPlan()` is called in webhook handler
4. Check database: `SELECT * FROM user_plans WHERE user_id = 'your-user-id'`

---

## Security Notes

⚠️ **Important:**
- Never commit webhook secrets to git
- Use different secrets for test and production
- Rotate secrets if compromised
- Keep `.env.local` in `.gitignore`

---

## Next Steps

1. ✅ Add webhook secret to `.env.local` (for local development)
2. ✅ Add webhook secret to production environment (for production)
3. ✅ Test webhook with test event
4. ✅ Verify plan updates work after checkout

For complete setup guide, see:
- `STRIPE_SETUP.md` - Full Stripe configuration
- `PLAN_CAPS_SETUP.md` - Plan caps setup guide
