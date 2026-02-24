# Quick Launch Guide - Deploy ExecuteOS Now

## 🚀 Launch in 3 Steps

### Step 1: Add Environment Variables to Vercel

Go to **Vercel Dashboard → Your Project → Settings → Environment Variables** and add:

**Add these in Vercel** (get values from each service dashboard; see `.env.example`):
```bash
# Stripe (from Stripe Dashboard)
STRIPE_SECRET_KEY=sk_live_xxxxx
STRIPE_WEBHOOK_SECRET=whsec_xxxxx

# Google OAuth (from Google Cloud Console)
GOOGLE_CLIENT_ID=xxxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-xxxxx
GOOGLE_REDIRECT_URI=https://your-domain.com/api/auth/google/callback

# App URL
NEXT_PUBLIC_APP_URL=https://your-domain.com
NODE_ENV=production
CRON_SECRET=your-cron-secret
```

**Still Need (add these):**
```bash
# Supabase (get from Supabase Dashboard → Settings → API)
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# OpenAI (get from https://platform.openai.com/api-keys)
OPENAI_API_KEY=sk-your-openai-key
```

### Step 2: Deploy

**Option A: Vercel CLI**
```bash
vercel --prod
```

**Option B: Git Push (if connected)**
```bash
git add .
git commit -m "Production launch"
git push origin main
```

### Step 3: Verify & Configure

1. **Health Check**: `https://digi-runner.com/api/healthz` → Should return `{"status":"ok"}`

2. **Stripe Webhook**:
   - Stripe Dashboard → Webhooks → Add endpoint
   - URL: `https://digi-runner.com/api/stripe/webhook`
   - Events: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`
   - Secret should be: `whsec_3ZYpghdPtoldhcfEfnz12hli553WEUAP`

3. **Google OAuth**:
   - Google Cloud Console → APIs & Services → Credentials
   - Update redirect URI: `https://digi-runner.com/api/auth/google/callback`

## ✅ You're Live!

Once deployed, visit `https://digi-runner.com` and start using ExecuteOS!

## 📋 All Keys Summary

See `DEPLOYMENT_KEYS.md` for complete list of all keys found.
