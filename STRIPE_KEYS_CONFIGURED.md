# Stripe Keys Configuration

## ✅ Keys Received

### Stripe Secret Key (LIVE)
- **Key:** `sk_live_xxxxx` (set in env, never commit)
- **Type:** Live (Production)
- **Status:** ⚠️ **LIVE KEY** - Use with caution in production only

### Webhook Secrets
- **Local/Test:** `whsec_xxxxx` (from Stripe CLI)
- **Production:** `whsec_xxxxx` (from Stripe Dashboard webhook)

---

## ⚠️ Important Security Notes

### This is a LIVE Stripe Key
- **DO NOT** use for local development/testing
- **DO NOT** commit to git
- **ONLY** use in production environment
- If exposed, **rotate immediately** in Stripe Dashboard

### For Local Development
Use a **test key** instead:
- Get from Stripe Dashboard → Developers → API keys
- Look for "Test mode" toggle
- Use key starting with `sk_test_`

---

## Configuration

### Production Environment Variables

```bash
# Stripe (LIVE - Production Only)
STRIPE_SECRET_KEY=sk_live_xxxxx
STRIPE_WEBHOOK_SECRET=whsec_xxxxx
STRIPE_PRO_PRICE_ID=price_xxxxx  # Add your PRO price ID
STRIPE_ELITE_PRICE_ID=price_xxxxx  # Add your ELITE price ID

# App URL
NEXT_PUBLIC_APP_URL=https://your-domain.com
```

### Local Development (.env.local)

```bash
# Stripe (TEST - Local Development)
STRIPE_SECRET_KEY=sk_test_xxxxx  # Get from Stripe Dashboard (Test Mode)
STRIPE_WEBHOOK_SECRET=whsec_1kp1JIMNhyx6mtt5u1VLbYJxmkHdQTeV
STRIPE_PRO_PRICE_ID=price_xxxxx  # Test mode price ID
STRIPE_ELITE_PRICE_ID=price_xxxxx  # Test mode price ID

# App URL
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

---

## Next Steps

1. **Add to Production Environment:**
   - Vercel: Settings → Environment Variables
   - Railway: Variables tab
   - Other: Add to production environment config

2. **Get Test Key for Local:**
   - Stripe Dashboard → Toggle to "Test mode"
   - Copy test secret key (starts with `sk_test_`)
   - Add to `.env.local`

3. **Create Price IDs:**
   - Create PRO and ELITE products in Stripe
   - Copy Price IDs
   - Add to environment variables

4. **Verify Configuration:**
   ```bash
   # Check if keys are set (don't show values)
   echo "Secret key set: $([ -n "$STRIPE_SECRET_KEY" ] && echo 'Yes' || echo 'No')"
   echo "Webhook secret set: $([ -n "$STRIPE_WEBHOOK_SECRET" ] && echo 'Yes' || echo 'No')"
   ```

---

## Security Checklist

- [ ] Live key only in production environment
- [ ] Test key in `.env.local` for development
- [ ] `.env.local` in `.gitignore`
- [ ] Never commit keys to git
- [ ] Rotate keys if exposed
- [ ] Use different keys for test and production

---

## Troubleshooting

### "Invalid API Key" Error

**Problem:** Stripe API calls failing

**Solution:**
1. Verify key is copied completely (no extra spaces)
2. Check you're using correct key for environment (test vs live)
3. Verify key hasn't been rotated in Stripe Dashboard

### Webhook Signature Verification Fails

**Problem:** Webhooks rejected with "Invalid signature"

**Solution:**
1. Verify `STRIPE_WEBHOOK_SECRET` matches Stripe Dashboard
2. Check you're using correct secret for environment
3. Ensure secret is copied completely

---

## Support

For issues:
1. Check Stripe Dashboard → **Developers** → **Logs**
2. Verify keys are set correctly
3. Test with test mode first before using live keys
