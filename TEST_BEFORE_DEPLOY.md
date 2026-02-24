# Test Locally Before Deploying

## ✅ Test Your App Locally First

Before deploying to Vercel, test everything locally to make sure it works.

## Step 1: Start Dev Server

```bash
npm run dev
```

Server will start at: `http://localhost:3000`

## Step 2: Test Key Features

### 1. Health Check
Visit: `http://localhost:3000/api/healthz`
- Should return: `{"status":"ok"}`

### 2. Landing Page
Visit: `http://localhost:3000`
- Should load landing page
- Should show demo link

### 3. Demo Page
Visit: `http://localhost:3000/demo`
- Should load demo chat interface
- Try typing a message (e.g., "write a sales script")
- Should stream response

### 4. Sign Up / Login
Visit: `http://localhost:3000/auth/login`
- Should load login page
- Test "Continue with Google" (if OAuth configured)

### 5. App Home (after login)
Visit: `http://localhost:3000/app`
- Should load chat interface
- Should show user account info

## Step 3: Check Environment Variables

Make sure `.env.local` has all required variables:

```bash
# Check if .env.local exists and has keys
cat .env.local | grep -E "SUPABASE|OPENAI|STRIPE|GOOGLE" | wc -l
# Should show at least 10+ variables
```

## Step 4: Test Database Connection

1. Try creating a goal
2. Check Supabase dashboard to see if data appears
3. Verify no connection errors in console

## Step 5: Test Key Flows

### Content Request (THINK mode)
- Type: "write a sales script for my product"
- Should: Stream content immediately, no execution UI

### Execution Request (EXECUTE mode)
- Type: "send an email to john@example.com"
- Should: Show clarification or execution plan

## ✅ If Everything Works Locally

Once you've verified everything works:

1. **Stop dev server**: `Ctrl+C`
2. **Deploy to Vercel**: Follow `DEPLOY_INSTRUCTIONS.md`
3. **Add environment variables** to Vercel Dashboard
4. **Deploy**: `npm run deploy` or via Vercel Dashboard

## 🐛 If Something Doesn't Work

1. **Check console errors** in browser
2. **Check server logs** in terminal
3. **Verify environment variables** in `.env.local`
4. **Check database connection** in Supabase dashboard
5. **See troubleshooting**: `docs/RUNBOOK.md`

## Quick Test Checklist

- [ ] Dev server starts without errors
- [ ] Health check returns "ok"
- [ ] Landing page loads
- [ ] Demo page works
- [ ] Can sign in (if OAuth configured)
- [ ] Chat interface loads
- [ ] Content requests stream properly
- [ ] No console errors
- [ ] Database connection works

Once all checked, you're ready to deploy! 🚀
