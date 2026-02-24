# ⚡ Quick Deploy - ExecuteOS

## 🎯 Fastest Path to Deploy

### Method 1: Vercel Dashboard (Recommended - 5 minutes)

1. **Go to Vercel**: https://vercel.com/dashboard
2. **Import/Select Project**: Import from Git or select existing
3. **Add Environment Variables**:
   - Settings → Environment Variables
   - Copy all 13 variables from `VERCEL_ENV_VARS.txt`
   - Set to **Production** environment
4. **Deploy**: Click "Deploy" or push to main branch

### Method 2: CLI (If you prefer command line)

```bash
# 1. Login to Vercel
npx vercel login

# 2. Add environment variables via Vercel Dashboard first
# (Go to Vercel Dashboard → Settings → Environment Variables)

# 3. Deploy
npm run deploy
```

## 📋 Environment Variables Checklist

Copy these 13 variables to Vercel (see `VERCEL_ENV_VARS.txt`):

- [ ] NEXT_PUBLIC_SUPABASE_URL
- [ ] NEXT_PUBLIC_SUPABASE_ANON_KEY
- [ ] SUPABASE_SERVICE_ROLE_KEY
- [ ] OPENAI_API_KEY
- [ ] NEXT_PUBLIC_APP_URL
- [ ] NODE_ENV
- [ ] GOOGLE_CLIENT_ID
- [ ] GOOGLE_CLIENT_SECRET
- [ ] GOOGLE_REDIRECT_URI
- [ ] STRIPE_SECRET_KEY
- [ ] STRIPE_WEBHOOK_SECRET
- [ ] NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
- [ ] CRON_SECRET

## ✅ Verify Deployment

After deployment:

1. **Health**: https://digi-runner.com/api/healthz → `{"status":"ok"}`
2. **Home**: https://digi-runner.com → Landing page loads
3. **Demo**: https://digi-runner.com/demo → Demo works

## 🔧 Post-Deploy (5 minutes)

1. **Stripe Webhook**: Add endpoint `https://digi-runner.com/api/stripe/webhook`
2. **Google OAuth**: Add redirect URI `https://digi-runner.com/api/auth/google/callback`

## 🎉 Done!

You're live at **https://digi-runner.com**!
