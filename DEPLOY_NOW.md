# 🚀 Deploy ExecuteOS Now - Step by Step

## ✅ Pre-Deployment Checklist

- [x] All keys collected (see `DEPLOYMENT_KEYS.md`)
- [x] Build passes (`npm run build`)
- [x] Typecheck passes (`npm run typecheck`)
- [x] All environment variables ready

## Step 1: Install Vercel CLI (if needed)

```bash
npm i -g vercel
```

## Step 2: Login to Vercel

```bash
vercel login
```

## Step 3: Add Environment Variables to Vercel

**Option A: Via Vercel Dashboard (Recommended)**
1. Go to https://vercel.com/dashboard
2. Select your project (or create new)
3. Go to **Settings** → **Environment Variables**
4. Add each variable from `DEPLOYMENT_KEYS.md`:
   - Set environment to **Production** (and Preview/Development if needed)
   - Copy each variable exactly as shown

**Option B: Via Vercel CLI**
```bash
# Add each variable (replace with actual values from DEPLOYMENT_KEYS.md)
vercel env add NEXT_PUBLIC_SUPABASE_URL production
vercel env add NEXT_PUBLIC_SUPABASE_ANON_KEY production
vercel env add SUPABASE_SERVICE_ROLE_KEY production
vercel env add OPENAI_API_KEY production
vercel env add NEXT_PUBLIC_APP_URL production
vercel env add NODE_ENV production
vercel env add GOOGLE_CLIENT_ID production
vercel env add GOOGLE_CLIENT_SECRET production
vercel env add GOOGLE_REDIRECT_URI production
vercel env add STRIPE_SECRET_KEY production
vercel env add STRIPE_WEBHOOK_SECRET production
vercel env add NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY production
vercel env add CRON_SECRET production
```

## Step 4: Deploy to Production

```bash
vercel --prod
```

Or if connected to Git:
```bash
git add .
git commit -m "Production deployment - all keys ready"
git push origin main
# Vercel will auto-deploy
```

## Step 5: Verify Deployment

After deployment completes:

1. **Health Check**:
   ```bash
   curl https://digi-runner.com/api/healthz
   ```
   Should return: `{"status":"ok"}`

2. **Home Page**:
   - Visit: `https://digi-runner.com`
   - Should load landing page

3. **Demo Page**:
   - Visit: `https://digi-runner.com/demo`
   - Should load demo chat interface

## Step 6: Post-Deployment Configuration

### Configure Stripe Webhook

1. Go to Stripe Dashboard → **Webhooks** → **Add endpoint**
2. **Endpoint URL**: `https://digi-runner.com/api/stripe/webhook`
3. **Description**: `ExecuteOS Production Billing`
4. **Select Events**:
   - ✅ `checkout.session.completed`
   - ✅ `customer.subscription.created`
   - ✅ `customer.subscription.updated`
   - ✅ `customer.subscription.deleted`
   - ✅ `invoice.paid`
   - ✅ `invoice.payment_failed`
5. **Copy Signing Secret** (should match: `whsec_3ZYpghdPtoldhcfEfnz12hli553WEUAP`)
6. Verify it matches `STRIPE_WEBHOOK_SECRET` in Vercel

### Update Google OAuth Redirect URI

1. Go to Google Cloud Console → **APIs & Services** → **Credentials**
2. Click on your OAuth 2.0 Client ID
3. Under **Authorized redirect URIs**, add:
   - `https://digi-runner.com/api/auth/google/callback`
4. **Save**

## Step 7: Test Production

1. **Sign Up**: Create a new account
2. **OAuth**: Test Google OAuth connection
3. **Demo**: Test demo chat interface
4. **Goals**: Create a test goal
5. **Billing**: Test upgrade flow (use test card: `4242 4242 4242 4242`)

## Troubleshooting

### Build Fails
- Check Vercel build logs
- Verify all environment variables are set
- Check Node.js version (should be 18+)

### Health Check Fails
- Check environment variables in Vercel
- Verify Supabase connection
- Check Vercel function logs

### OAuth Not Working
- Verify redirect URI matches exactly
- Check OAuth credentials in Vercel env vars
- Check Google Cloud Console settings

### Database Errors
- Verify migrations applied to production Supabase
- Check RLS policies enabled
- Verify Supabase credentials

## 🎉 You're Live!

Once deployed and verified, ExecuteOS is live at `https://digi-runner.com`!

Monitor:
- Vercel Dashboard → Deployments
- Supabase Dashboard → Logs
- Stripe Dashboard → Webhooks → Logs
