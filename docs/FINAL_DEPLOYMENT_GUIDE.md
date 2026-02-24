# 🚀 Final Deployment Guide - ExecuteOS

## ✅ Status: Ready to Deploy

All environment variables are documented in `VERCEL_ENV_VARS.txt`. You're ready to deploy!

## Quick Deploy (5 minutes)

### Step 1: Add Environment Variables to Vercel

1. Go to **Vercel Dashboard**: https://vercel.com/dashboard
2. Select your project (or create new)
3. Go to **Settings** → **Environment Variables**
4. Copy all variables from `VERCEL_ENV_VARS.txt`:
   - Set environment to **Production** (and Preview/Development if needed)
   - Add each variable exactly as shown

**All 13 Variables:** (use your own values from each dashboard; see `.env.example`)
```
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
OPENAI_API_KEY=sk-xxxxx
NEXT_PUBLIC_APP_URL=https://your-domain.com
NODE_ENV=production
GOOGLE_CLIENT_ID=xxxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-xxxxx
GOOGLE_REDIRECT_URI=https://your-domain.com/api/auth/google/callback
STRIPE_SECRET_KEY=sk_live_xxxxx
STRIPE_WEBHOOK_SECRET=whsec_xxxxx
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_xxxxx
CRON_SECRET=your-cron-secret
```

### Step 2: Deploy

**Option A: Vercel CLI**
```bash
npm run deploy
# Or: vercel --prod
```

**Option B: Git Push (if connected)**
```bash
git add .
git commit -m "Production deployment - all phases complete"
git push origin main
# Vercel will auto-deploy
```

### Step 3: Verify Deployment

After deployment completes (2-3 minutes):

1. **Health Check**:
   ```bash
   curl https://digi-runner.com/api/healthz
   ```
   Should return: `{"status":"ok"}`

2. **Home Page**:
   - Visit: `https://digi-runner.com`
   - Should load landing page

3. **Onboarding Flow**:
   - Visit: `https://digi-runner.com/onboarding`
   - Complete the "holy sh*t" onboarding
   - Verify receipt generation

4. **Demo Page**:
   - Visit: `https://digi-runner.com/demo`
   - Test conversation flow

### Step 4: Post-Deploy Configuration

#### Stripe Webhook (Required for Billing)

1. Go to **Stripe Dashboard**: https://dashboard.stripe.com/webhooks
2. Click **Add endpoint**
3. Set URL: `https://digi-runner.com/api/stripe/webhook`
4. Select events:
   - `checkout.session.completed`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.payment_succeeded`
   - `invoice.payment_failed`
5. Copy webhook secret and set as `STRIPE_WEBHOOK_SECRET` in Vercel

#### Google OAuth (Required for Gmail/Calendar)

1. Go to **Google Cloud Console**: https://console.cloud.google.com
2. Navigate to **APIs & Services** → **Credentials**
3. Find your OAuth 2.0 Client ID
4. Add authorized redirect URI: `https://digi-runner.com/api/auth/google/callback`
5. Save changes

#### Run Migrations

```bash
# Connect to Supabase
supabase link --project-ref qdzmseeidiynvotgzdmp

# Run migrations
supabase db push
```

Or via Supabase Dashboard:
1. Go to **Supabase Dashboard** → **SQL Editor**
2. Run migrations from `supabase/migrations/` directory

## Monitoring

### Sentry (Error Tracking)

If you have Sentry configured:
- Check Sentry dashboard for errors
- Monitor performance metrics
- Set up alerts for critical errors

### Performance Budgets

Monitor in CI/CD:
- First token latency (p95 < 1.5s)
- Streaming stability
- Stuck run recovery rate

### Health Checks

Run periodically:
```bash
npm run doctor
```

## Troubleshooting

### Issue: Build fails
- Check environment variables are set correctly
- Verify all required variables are present
- Check build logs in Vercel dashboard

### Issue: Health check fails
- Verify Supabase connection
- Check OpenAI API key is valid
- Review Vercel function logs

### Issue: Onboarding doesn't work
- Check database migrations are applied
- Verify `identity_profiles` table exists
- Check Supabase RLS policies

### Issue: Stripe webhook fails
- Verify webhook secret matches
- Check webhook URL is correct
- Review Stripe webhook logs

## Success Criteria

✅ Health endpoint returns `{"status":"ok"}`
✅ Home page loads without errors
✅ Onboarding flow completes successfully
✅ Receipt is generated
✅ Referral code is created
✅ No errors in Sentry (if configured)

## Next Steps After Deployment

1. **Test Core Features**:
   - Complete onboarding
   - Create a task
   - Test execution flow
   - Verify receipts

2. **Monitor Performance**:
   - Check Sentry for errors
   - Monitor performance budgets
   - Review user feedback

3. **Iterate**:
   - Fix any issues found
   - Optimize performance
   - Add features based on feedback

## Support

- **Documentation**: See `docs/` directory
- **Health Check**: Run `npm run doctor`
- **Deployment Keys**: See `VERCEL_ENV_VARS.txt`
- **Quick Deploy**: See `QUICK_DEPLOY.md`

---

**🎉 You're ready to deploy! All keys are configured and code is complete.**
