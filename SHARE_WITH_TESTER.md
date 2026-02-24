# Quick Share Instructions

## For You (Developer)

### 1. Start the Server

```bash
npm run dev
```

### 2. Share Access

**Option A: Same Network**
- Find your IP: `ifconfig | grep "inet "` (Mac) or `ipconfig` (Windows)
- Share: `http://YOUR_IP:3000`
- Example: `http://192.168.1.100:3000`

**Option B: External Access (ngrok)**
```bash
ngrok http 3000
```
- Share the ngrok URL (e.g., `https://abc123.ngrok.io`)

**Option C: Deployed**
- Share your deployed URL (Vercel, etc.)

### 3. Verify Health

Visit: `http://YOUR_URL/api/healthz`

Should show all checks as "ok".

---

## For Your Tester

### Quick Start

1. **Visit the URL** you shared
2. **Click "Try demo"** to see how it works
3. **Click "Sign in"** → **"Continue with Google"**
4. **Type a task** in the big input box:
   - "Get me 5 new clients"
   - "Handle my work admin"
   - "Run my social media"
5. **Click "Hand this over"**
6. **Watch it execute!**

### What to Test

- ✅ Landing page loads
- ✅ Demo mode works
- ✅ Can sign in with Google
- ✅ Can create a responsibility
- ✅ Execution queue shows steps
- ✅ Timeline shows events
- ✅ Pause/Resume works
- ✅ STOP ALL works (top right)
- ✅ Approvals page works
- ✅ Account page shows plan/usage

### If Something Breaks

1. **Take a screenshot**
2. **Check browser console** (F12 → Console tab)
3. **Copy any error messages**
4. **Share with developer**

---

## Common Issues

**"Can't connect"**
- Make sure dev server is running
- Check the URL is correct

**"Unauthorized"**
- Sign in again at `/auth/login`

**"Database error"**
- Developer needs to check Supabase connection

**"Nothing happens"**
- This is normal for new accounts
- Create a goal to see execution

---

## Need Help?

Share this file with your tester, or send them to `TESTER_ACCESS_GUIDE.md` for detailed instructions.
