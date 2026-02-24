# 🚀 Deployment Steps - ExecuteOS

## Quick Deploy (Automated)

### Option 1: Full Automated Deployment

```bash
# This will:
# 1. Add all env vars to Vercel
# 2. Build the project
# 3. Deploy to production
# 4. Verify deployment

npm run deploy:full
```

### Option 2: Step-by-Step

```bash
# Step 1: Add environment variables to Vercel
npm run deploy:setup

# Step 2: Deploy
npm run deploy

# Step 3: Verify
npm run deploy:verify
```

## Manual Deployment

### Step 1: Add Environment Variables to Vercel

**Via Dashboard (Recommended):**
1. Go to https://vercel.com/dashboard
2. Select your project
3. Go to **Settings** → **Environment Variables**
4. Copy all variables from `VERCEL_ENV_VARS.txt`
5. Set environment to **Production** (and Preview/Development)

**Via CLI:**
```bash
npm run deploy:setup
```

### Step 2: Deploy

```bash
npm run deploy
# Or: vercel --prod
```

### Step 3: Verify Deployment

```bash
npm run deploy:verify
```

Or manually check:
- Health: https://digi-runner.com/api/healthz
- Home: https://digi-runner.com
- Onboarding: https://digi-runner.com/onboarding

## Post-Deploy Configuration

### 1. Stripe Webhook

1. Go to **Stripe Dashboard** → **Webhooks**
2. Click **Add endpoint**
3. URL: `https://digi-runner.com/api/stripe/webhook`
4. Events:
   - `checkout.session.completed`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.payment_succeeded`
   - `invoice.payment_failed`
5. Copy webhook secret (should match your `STRIPE_WEBHOOK_SECRET`)

### 2. Google OAuth

1. Go to **Google Cloud Console** → **APIs & Services** → **Credentials**
2. Find your OAuth 2.0 Client ID
3. Add authorized redirect URI: `https://digi-runner.com/api/auth/google/callback`
4. Save

### 3. Database Migrations

**Option A: Via Supabase Dashboard (Recommended)**
1. Go to https://supabase.com/dashboard/project/qdzmseeidiynvotgzdmp
2. Navigate to **SQL Editor**
3. Copy each migration file from `supabase/migrations/`
4. Paste and run in order (sorted by filename)

**Option B: Via Script**
```bash
npm run migrate:run
```

**Option C: Via Supabase CLI**
```bash
# Link to project
supabase link --project-ref qdzmseeidiynvotgzdmp

# Push migrations
supabase db push
```

## Verification Checklist

After deployment, verify:

- [ ] Health endpoint returns `{"status":"ok"}`
- [ ] Home page loads without errors
- [ ] Onboarding flow works
- [ ] Receipt generation works
- [ ] Referral codes are created
- [ ] Stripe webhook receives events
- [ ] Google OAuth redirect works
- [ ] Database migrations applied
- [ ] No errors in Sentry (if configured)

## Troubleshooting

### Build Fails
- Check all environment variables are set in Vercel
- Verify variable names match exactly
- Check Vercel build logs

### Health Check Fails
- Verify Supabase connection
- Check OpenAI API key is valid
- Review Vercel function logs

### Migrations Fail
- Run migrations manually via Supabase Dashboard
- Check migration file syntax
- Verify Supabase service role key has permissions

## Support

- **Deployment Guide**: `docs/FINAL_DEPLOYMENT_GUIDE.md`
- **Environment Variables**: `VERCEL_ENV_VARS.txt`
- **Health Check**: Run `npm run doctor`
