# Webhook Secrets Configuration

## Webhook Secrets Received

### Local Testing Secret (Stripe CLI)
```
whsec_HRK7v7zuuoKpqGVNOcVWMTSCgbRk2wyN
```
- ✅ Added to `.env.local` for local development
- Use with: `stripe listen --forward-to localhost:3000/api/stripe/webhook`

### Production Secret (Stripe Dashboard)
```
whsec_Eg0dhOdZlw9MyyVy8mplA92ymzqfjQgb
```
- ⏳ For production environment
- Use when deploying to `digi-runner.com`
- Add to production environment variables in your hosting platform

---

## Current Configuration

### Local Development (.env.local)
```bash
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_HRK7v7zuuoKpqGVNOcVWMTSCgbRk2wyN  # Local testing
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### Production Environment
```bash
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_Eg0dhOdZlw9MyyVy8mplA92ymzqfjQgb  # Production
NEXT_PUBLIC_APP_URL=https://digi-runner.com
```

---

## Which Secret to Use When?

### Local Testing (Development)
- **Use:** `whsec_HRK7v7zuuoKpqGVNOcVWMTSCgbRk2wyN`
- **When:** Testing webhooks locally with Stripe CLI
- **Where:** `.env.local` (already added ✅)

### Production
- **Use:** `whsec_Eg0dhOdZlw9MyyVy8mplA92ymzqfjQgb`
- **When:** Deploying to `digi-runner.com`
- **Where:** Production environment variables (Vercel, Railway, etc.)

---

## Verify Configuration

### Local Development
```bash
./scripts/check-stripe-config.sh
```

Should show:
```
✅ STRIPE_SECRET_KEY: Set (Live Mode)
✅ STRIPE_WEBHOOK_SECRET: Set
```

### Test Local Webhook

1. **Start dev server** (Terminal 1):
   ```bash
   npm run dev
   ```

2. **Start webhook listener** (Terminal 2):
   ```bash
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   ```
   
   **Note:** This will show a different webhook secret - that's normal! The one in `.env.local` is what the server uses.

3. **Test webhook** (Terminal 3):
   ```bash
   stripe trigger checkout.session.completed
   ```

4. **Verify in database**:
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

---

## Production Deployment

When deploying to production:

1. **Set environment variables** in your hosting platform:
   ```bash
   STRIPE_WEBHOOK_SECRET=whsec_Eg0dhOdZlw9MyyVy8mplA92ymzqfjQgb
   NEXT_PUBLIC_APP_URL=https://digi-runner.com
   ```

2. **Verify webhook endpoint** is accessible:
   ```
   https://digi-runner.com/api/stripe/webhook
   ```

3. **Test in Stripe Dashboard**:
   - Go to: Webhooks → Your endpoint
   - Click: "Send test webhook"
   - Verify it's received and processed

---

## Security Notes

⚠️ **Keep secrets secure:**
- Local secret: In `.env.local` (already in `.gitignore`) ✅
- Production secret: Only in production environment variables
- Never commit secrets to git
- Never share secrets publicly

---

## Troubleshooting

**Webhook not working locally?**
- Make sure `STRIPE_WEBHOOK_SECRET` in `.env.local` matches the one from `stripe listen`
- Restart dev server after adding secret
- Check server logs for errors

**Webhook not working in production?**
- Verify production secret is set correctly
- Check webhook endpoint is accessible
- Check Stripe Dashboard → Webhooks → Recent events for errors

---

**Status:** ✅ Local webhook secret added to `.env.local`

**Next:** Test local webhook, then configure production when deploying!
