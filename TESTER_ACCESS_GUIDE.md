# ExecuteOS Tester Access Guide

## Quick Start for Testers

### Option 1: Local Development (You run it, they test)

1. **Start the development server:**
   ```bash
   npm run dev
   ```

2. **Share your local URL:**
   - If testing on same network: `http://YOUR_LOCAL_IP:3000`
   - Find your IP: `ifconfig` (Mac/Linux) or `ipconfig` (Windows)
   - Example: `http://192.168.1.100:3000`

3. **Or use ngrok for external access:**
   ```bash
   # Install ngrok if needed: https://ngrok.com/download
   ngrok http 3000
   ```
   - Share the ngrok URL (e.g., `https://abc123.ngrok.io`)

### Option 2: Deployed Version (Recommended)

If you have a deployed version (Vercel, etc.), share that URL directly.

---

## Test Account Setup

### Option A: Google OAuth (Recommended)

1. **Tester signs in with their Google account:**
   - Go to `/auth/login`
   - Click "Continue with Google"
   - Authorize the app

2. **First-time setup:**
   - The system will create their account automatically
   - They'll be redirected to `/app`

### Option B: Create Test Account Manually

If you need to create a test account manually:

1. **In Supabase Dashboard:**
   - Go to Authentication → Users
   - Click "Add user" → "Create new user"
   - Enter email and password
   - Share credentials with tester

2. **Tester signs in:**
   - Go to `/auth/login`
   - Use email/password (if that option exists)

---

## What to Test

### 1. Landing Page (`/`)
- [ ] Page loads without errors
- [ ] "Try demo" button works
- [ ] "Sign in" button works

### 2. Demo Mode (`/demo`)
- [ ] Can enter a task
- [ ] Execution queue appears
- [ ] Shows "Connect to continue" blocker
- [ ] "Continue with Google" button works

### 3. Sign In (`/auth/login`)
- [ ] Google OAuth button works
- [ ] Redirects to `/app` after sign in

### 4. Main App (`/app`)
- [ ] Universal input appears
- [ ] Can type a responsibility
- [ ] "Hand this over" button works
- [ ] Redirects to responsibility detail page
- [ ] Daily summary shows (or "All quiet" message)
- [ ] Responsibilities list shows existing goals

### 5. Responsibility Detail (`/r/[id]`)
- [ ] Page loads with all sections:
  - Execution Queue
  - Timeline
  - Receipts
  - Health panel
- [ ] If no events: Shows "Monitoring..." message
- [ ] Pause/Resume button works
- [ ] STOP ALL button works (in top bar)

### 6. Approvals (`/approvals`)
- [ ] Lists pending approvals (if any)
- [ ] Approve/Deny buttons work
- [ ] Inline edit works (for emails/messages)

### 7. Account (`/account`)
- [ ] Shows plan tier
- [ ] Shows usage stats
- [ ] Upgrade buttons work (if FREE)

---

## Common Issues & Solutions

### "Unauthorized" errors
- **Solution:** Make sure tester is signed in
- Check: Go to `/auth/login` and sign in again

### "Database error" or connection issues
- **Solution:** Check that Supabase is running and env vars are set
- Verify: Visit `/api/healthz` to check system health

### OAuth not working
- **Solution:** Check Google OAuth credentials in `.env`
- Required: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- Make sure redirect URI is configured in Google Console

### Page not loading
- **Solution:** Check dev server is running
- Check: `npm run dev` output for errors
- Verify: Port 3000 is not in use by another app

### "No events" or empty states
- **This is normal** for new accounts
- The system will show "Monitoring..." or "All quiet"
- Create a goal to see execution in action

---

## Environment Checklist

Before sharing, make sure these are set:

```bash
# Required
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
OPENAI_API_KEY=your_openai_key

# For OAuth (if using)
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret

# Optional but recommended
NEXT_PUBLIC_APP_URL=http://localhost:3000  # or your deployed URL
```

---

## Quick Test Script

Share this with your tester:

1. **Visit the app URL** (local or deployed)
2. **Click "Try demo"** - See how it works
3. **Sign in with Google** - Create account
4. **Type a task** in the universal input:
   - "Get me 5 new clients"
   - "Handle my work admin"
   - "Run my social media"
5. **Click "Hand this over"**
6. **Watch the execution queue** fill up
7. **Check the timeline** for events
8. **Try pausing** a responsibility
9. **Check approvals** page (if any pending)
10. **Visit account page** to see plan/usage

---

## Health Check

Before sharing, verify the system is healthy:

```bash
# Check health endpoint
curl http://localhost:3000/api/healthz

# Should return:
# {
#   "status": "ok",
#   "checks": {
#     "env": { "status": "ok" },
#     "database": { "status": "ok" },
#     "tables": { "status": "ok" },
#     "auth": { "status": "ok" }
#   }
# }
```

---

## Support

If tester encounters issues:

1. **Check browser console** for errors (F12 → Console)
2. **Check network tab** for failed API calls
3. **Share error messages** with you
4. **Include request IDs** from error messages (if present)

For debugging, enable diagnostics:
- Visit `/account?debug=1`
- Click "Diagnostics" button
- Copy debug bundle and share

---

## Next Steps After Testing

1. **Collect feedback:**
   - What worked well?
   - What was confusing?
   - What broke?
   - What's missing?

2. **Check logs:**
   - Server logs (terminal running `npm run dev`)
   - Supabase logs (Dashboard → Logs)
   - Client errors (Diagnostics drawer)

3. **Fix issues** based on feedback
4. **Iterate** and test again

---

## Security Notes

- **Don't share** `.env` file or API keys
- **Use test accounts** for testing, not production data
- **Revoke access** after testing if needed
- **Monitor usage** in Supabase dashboard
