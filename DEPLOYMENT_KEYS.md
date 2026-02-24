# Deployment Keys - ExecuteOS Production

## 🔑 All Keys Found from Previous Conversations

### Stripe Keys (Production)

```bash
# Stripe Live Secret Key
STRIPE_SECRET_KEY=sk_live_xxxxx

# Stripe Publishable Key (Production)
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_xxxxx

# Stripe Webhook Secret (Production)
STRIPE_WEBHOOK_SECRET=whsec_xxxxx

# Stripe Webhook Secret (Local/Test)
# STRIPE_WEBHOOK_SECRET=whsec_xxxxx
```

### Google OAuth Keys

```bash
# Google OAuth Client ID
GOOGLE_CLIENT_ID=xxxxx.apps.googleusercontent.com

# Google OAuth Client Secret
GOOGLE_CLIENT_SECRET=GOCSPX-xxxxx

# Google Redirect URI (Production)
GOOGLE_REDIRECT_URI=https://digi-runner.com/api/auth/google/callback

# Google Redirect URI (Local/Dev)
# GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback
```

### Cron Secret

```bash
CRON_SECRET=your-cron-secret
```

### Production Domain

```bash
NEXT_PUBLIC_APP_URL=https://digi-runner.com
```

### Supabase Keys

```bash
# Supabase Project URL
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co

# Supabase Anon Key (Public)
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key

# Supabase Service Role Key (Secret)
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

## 📋 Complete Production Environment Variables

Copy these to your Vercel (or other platform) environment variables:

```bash
# ============================================
# REQUIRED - Core Configuration
# ============================================

# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# OpenAI API Key
OPENAI_API_KEY=sk-xxxxx

# Application URL
NEXT_PUBLIC_APP_URL=https://digi-runner.com
NODE_ENV=production

# ============================================
# REQUIRED - OAuth (Google)
# ============================================

GOOGLE_CLIENT_ID=xxxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-xxxxx
GOOGLE_REDIRECT_URI=https://your-domain.com/api/auth/google/callback

# ============================================
# REQUIRED - Stripe (Billing)
# ============================================

STRIPE_SECRET_KEY=sk_live_xxxxx
STRIPE_WEBHOOK_SECRET=whsec_xxxxx
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_xxxxx

# Stripe Price IDs (Create products in Stripe Dashboard first)
# STRIPE_PRO_PRICE_ID=price_xxxxx
# STRIPE_ELITE_PRICE_ID=price_xxxxx

# ============================================
# OPTIONAL - Cron Jobs
# ============================================

CRON_SECRET=your-cron-secret
```

## ⚠️ Still Need to Add

These keys were not found in the documentation - you'll need to add them:

1. **Supabase Keys**: ✅ **ALL ADDED** (see above)
   - `NEXT_PUBLIC_SUPABASE_URL`: ✅ **ADDED**
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: ✅ **ADDED**
   - `SUPABASE_SERVICE_ROLE_KEY`: ✅ **ADDED**

2. **OpenAI API Key**: ✅ **ADDED** (see above)

3. **Stripe Publishable Key**: ✅ **ADDED** (see above)

4. **Stripe Price IDs** (after creating products):
   - `STRIPE_PRO_PRICE_ID`
   - `STRIPE_ELITE_PRICE_ID`
   - Get from: Stripe Dashboard → Products → Copy Price ID

## 🚀 Quick Deploy Steps

1. **Add all environment variables to Vercel**:
   - Go to Vercel Dashboard → Your Project → Settings → Environment Variables
   - Add each variable from the list above

2. **Deploy**:
   ```bash
   vercel --prod
   ```
   Or push to main branch if connected to Vercel

3. **Verify**:
   - Health check: `https://digi-runner.com/api/healthz`
   - Home page: `https://digi-runner.com`

4. **Configure Stripe Webhook**:
   - Stripe Dashboard → Webhooks → Add endpoint
   - URL: `https://digi-runner.com/api/stripe/webhook`
   - Events: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`
   - Copy webhook secret (should match `whsec_3ZYpghdPtoldhcfEfnz12hli553WEUAP`)

5. **Update Google OAuth Redirect URI**:
   - Google Cloud Console → APIs & Services → Credentials
   - Update redirect URI to: `https://digi-runner.com/api/auth/google/callback`

## 📝 Notes

- **Stripe Key**: This is a LIVE key - only use in production
- **Domain**: Production domain is `digi-runner.com`
- **Webhook**: Production webhook secret is `whsec_3ZYpghdPtoldhcfEfnz12hli553WEUAP`
- **Google OAuth**: Already configured for `digi-runner.com`

## 🔒 Security

- Never commit this file to git
- Rotate keys if exposed
- Use different keys for test and production
- Keep service role keys secret
