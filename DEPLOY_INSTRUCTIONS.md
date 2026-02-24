# 🚀 Deploy ExecuteOS - Quick Instructions

## ✅ All Keys Ready!

All environment variables are collected in `DEPLOYMENT_KEYS.md` and `VERCEL_ENV_VARS.txt`.

## Option 1: Deploy via Vercel Dashboard (Easiest)

### Step 1: Add Environment Variables

1. Go to **https://vercel.com/dashboard**
2. Select your project (or **Import Project** if new)
3. Go to **Settings** → **Environment Variables**
4. **Add each variable** from `VERCEL_ENV_VARS.txt`:
   - Click **"Add New"**
   - Paste variable name and value
   - Select **Production** environment
   - Click **Save**
   - Repeat for all 13 variables

### Step 2: Deploy

1. Go to **Deployments** tab
2. Click **"Redeploy"** (or push to main branch if connected to Git)
3. Wait for deployment to complete (~2-3 minutes)

### Step 3: Verify

1. **Health Check**: Visit `https://digi-runner.com/api/healthz`
   - Should return: `{"status":"ok"}`

2. **Home Page**: Visit `https://digi-runner.com`
   - Should load landing page

3. **Demo**: Visit `https://digi-runner.com/demo`
   - Should load demo chat interface

## Option 2: Deploy via CLI

### Step 1: Install Vercel CLI

```bash
npm install --save-dev vercel
```

### Step 2: Login

```bash
npx vercel login
```

### Step 3: Add Environment Variables

**Important**: Add all variables to Vercel Dashboard first (see Option 1, Step 1)

### Step 4: Deploy

```bash
npm run deploy
```

Or:
```bash
npx vercel --prod
```

## Post-Deployment Configuration

### 1. Configure Stripe Webhook

1. Go to **Stripe Dashboard** → **Webhooks** → **Add endpoint**
2. **Endpoint URL**: `https://digi-runner.com/api/stripe/webhook`
3. **Events**: Select all subscription events
4. **Copy Signing Secret** → Verify it matches `whsec_3ZYpghdPtoldhcfEfnz12hli553WEUAP`

### 2. Update Google OAuth

1. Go to **Google Cloud Console** → **APIs & Services** → **Credentials**
2. Click your OAuth 2.0 Client ID
3. Add redirect URI: `https://digi-runner.com/api/auth/google/callback`
4. **Save**

## 🎉 You're Live!

Once deployed, ExecuteOS is live at `https://digi-runner.com`!

## Quick Reference

- **All Keys**: `DEPLOYMENT_KEYS.md`
- **Quick Copy**: `VERCEL_ENV_VARS.txt`
- **Full Guide**: `docs/DEPLOYMENT.md`
- **Troubleshooting**: `docs/RUNBOOK.md`
