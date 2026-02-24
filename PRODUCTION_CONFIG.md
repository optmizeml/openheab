# Production Configuration - digi-runner.com

## Domain Information

**Production Domain:** `digi-runner.com`  
**Webhook Endpoint:** `https://digi-runner.com/api/stripe/webhook`

---

## Production Webhook Setup

### Step 1: Create Webhook Endpoint in Stripe

1. **Go to Stripe Dashboard**:
   - Developers → Webhooks → **Add endpoint**

2. **Set Endpoint URL**:
   ```
   https://digi-runner.com/api/stripe/webhook
   ```

3. **Description** (optional):
   ```
   Production billing webhook handler
   ```

4. **Select Events** (Select all of these):
   - ✅ `checkout.session.completed`
   - ✅ `customer.subscription.created`
   - ✅ `customer.subscription.updated`
   - ✅ `customer.subscription.deleted`
   - ✅ `invoice.paid`
   - ✅ `invoice.payment_failed`

5. **Copy Signing Secret**:
   - After creating, click on the webhook endpoint
   - Click **"Reveal"** next to "Signing secret"
   - Copy the secret (starts with `whsec_`)
   - **Save this** - you'll add it to production environment variables

---

## Environment Variables for Production

### Required Variables

```bash
# Stripe Configuration
STRIPE_SECRET_KEY=sk_live_xxxxx
STRIPE_WEBHOOK_SECRET=whsec_xxxxx

# Application URL
NEXT_PUBLIC_APP_URL=https://digi-runner.com

# Supabase (if different from dev)
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# Other required variables
OPENAI_API_KEY=sk-your-openai-key
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
GOOGLE_REDIRECT_URI=https://digi-runner.com/api/auth/google/callback

# Optional but recommended
CRON_SECRET=your-generated-secret
```

---

## OAuth Redirect URIs

### Google OAuth

**Update in Google Cloud Console:**
- Production: `https://digi-runner.com/api/auth/google/callback`
- Development: `http://localhost:3000/api/auth/google/callback`

### Slack OAuth (if using)

**Update in Slack App Settings:**
- Production: `https://digi-runner.com/api/auth/slack/callback`
- Development: `http://localhost:3000/api/auth/slack/callback`

---

## Deployment Checklist

### Pre-Deployment

- [ ] Production webhook endpoint created in Stripe
- [ ] Webhook signing secret copied
- [ ] All environment variables set in hosting platform
- [ ] OAuth redirect URIs updated for production
- [ ] Database migrations applied to production database
- [ ] Price ID verified in production database

### Post-Deployment

- [ ] Test webhook receives events (check Stripe Dashboard → Webhooks → Recent events)
- [ ] Test purchase flow with test card
- [ ] Verify subscription updates in database
- [ ] Test reconciliation cron job
- [ ] Monitor `stripe_events` table for errors

---

## Testing Production Webhook

### Option 1: Use Stripe Dashboard

1. Go to Stripe Dashboard → Webhooks
2. Click on your webhook endpoint
3. Click "Send test webhook"
4. Select event type (e.g., `checkout.session.completed`)
5. Click "Send test webhook"
6. Check webhook logs for success/failure

### Option 2: Use Stripe CLI (with production keys)

```bash
# Set production key
export STRIPE_API_KEY=sk_live_...

# Trigger test event
stripe trigger checkout.session.completed
```

### Verify in Database

```sql
SELECT 
  event_id,
  event_type,
  processed,
  error_message,
  created_at
FROM stripe_events
ORDER BY created_at DESC
LIMIT 10;
```

---

## Monitoring Production

### Key Metrics to Watch

1. **Webhook Success Rate**:
   ```sql
   SELECT 
     event_type,
     processed,
     COUNT(*) as count
   FROM stripe_events
   WHERE created_at > NOW() - INTERVAL '24 hours'
   GROUP BY event_type, processed;
   ```

2. **Failed Webhooks**:
   ```sql
   SELECT 
     event_id,
     event_type,
     error_message,
     created_at
   FROM stripe_events
   WHERE processed = false
   ORDER BY created_at DESC
   LIMIT 20;
   ```

3. **Subscription States**:
   ```sql
   SELECT status, COUNT(*) 
   FROM user_subscriptions 
   GROUP BY status;
   ```

---

## Domain-Specific Configuration

### Update Application URLs

**In your hosting platform (Vercel, Railway, etc.):**
- Set `NEXT_PUBLIC_APP_URL=https://digi-runner.com`
- Update any hardcoded URLs in code

### SSL Certificate

- Ensure SSL is enabled (HTTPS)
- Most hosting platforms handle this automatically
- Verify: `https://digi-runner.com` loads correctly

### DNS Configuration

- Point domain to your hosting platform
- Add CNAME or A records as required by your host
- Wait for DNS propagation (can take up to 48 hours)

---

## Quick Reference

**Production Webhook URL:**
```
https://digi-runner.com/api/stripe/webhook
```

**Production App URL:**
```
https://digi-runner.com
```

**Stripe Dashboard:**
- Webhooks: https://dashboard.stripe.com/webhooks
- API Keys: https://dashboard.stripe.com/apikeys
- Products: https://dashboard.stripe.com/products

---

**Ready to deploy?** Set up the production webhook endpoint in Stripe Dashboard first!
