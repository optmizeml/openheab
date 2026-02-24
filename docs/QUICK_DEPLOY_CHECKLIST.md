# Quick Deploy Checklist

## ✅ Pre-Deployment Status

Based on your existing configuration:

### Environment Variables Status
- ✅ OpenAI API Key: Configured (you mentioned you have it)
- ⚠️ Supabase: Needs verification
- ⚠️ Stripe: Needs verification  
- ⚠️ Google OAuth: Needs verification

### Code Status
- ✅ All 8 phases complete
- ✅ TypeScript: All errors fixed
- ✅ Build: Passing
- ✅ Core features: Implemented

## Quick Deploy Steps

### 1. Verify Environment Variables

Run the doctor to check what's configured:
```bash
npm run doctor
```

### 2. Set Missing Variables (if any)

If deploying to Vercel, add environment variables in Vercel dashboard:
- Go to your project → Settings → Environment Variables
- Add any missing variables from `env.example`

### 3. Run Migrations

```bash
# Check migrations
npm run verify:migrations

# Or apply manually
supabase migration up
```

### 4. Deploy

```bash
# Preview first
npm run deploy:preview

# Then production
npm run deploy
```

### 5. Post-Deploy Verification

1. Check health: `https://your-domain.com/api/health`
2. Test onboarding: `https://your-domain.com/onboarding`
3. Monitor Sentry for errors
4. Check performance budgets

## Environment Variables Needed

### Required (Core)
- `OPENAI_API_KEY` ✅ (you have it)
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_APP_URL`

### Required (OAuth)
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI`

### Required (Billing)
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `STRIPE_PUBLISHABLE_KEY`

### Optional
- `SERPAPI_API_KEY` (for web search)
- `SENTRY_DSN` (for error tracking)
- `CRON_SECRET` (for cron jobs)

## Quick Test Commands

```bash
# Check system health
npm run doctor

# Verify build
npm run build

# Run core tests
npm run test

# Check performance budgets
npm run test:perf
```

## Deployment URLs

After deployment:
- Production: `https://your-domain.vercel.app`
- Preview: Check Vercel dashboard

## Support

- Check `docs/DEPLOYMENT_READY_SUMMARY.md` for detailed guide
- Check `docs/ONBOARDING_TEST_GUIDE.md` for onboarding testing
- Check `docs/PERFORMANCE_MONITORING_GUIDE.md` for monitoring
