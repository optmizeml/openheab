# Quick Start: GET_CLIENTS Gmail

## 🚀 5-Minute Setup

### 1. Run Migration (2 min)
```sql
-- Copy and paste this in Supabase SQL Editor:
-- File: supabase/migrations/011_get_clients_gmail.sql
```

### 2. Set Environment Variables (1 min)
Add to `.env.local`:
```bash
CRON_SECRET=93a2bcebb0e046ebd5521bcbccb236f511a59fdf2ec86cbd441ec02130bcbe54
GOOGLE_CLIENT_ID=your-id
GOOGLE_CLIENT_SECRET=your-secret
GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback
```

### 3. Deploy to Vercel (1 min)
```bash
git add vercel.json
git commit -m "Add reply polling cron"
git push
```
Cron job auto-configures on deploy.

### 4. Connect Gmail (1 min)
- Go to your app
- Connect Google account
- Authorize Gmail access

### 5. Test (1 min)
1. Go to `/goal/get-clients/start`
2. Enter:
   - Offer: "Test service"
   - Ideal Customer: "Test customers"
   - Leads: `test@example.com`
3. Click Start
4. Watch live feed at `/goals/[id]`

## ✅ Done!

The cron job will automatically:
- Poll for replies every 2 minutes
- Qualify leads based on replies
- Send calendly links to qualified leads

See `GET_CLIENTS_SETUP.md` for detailed troubleshooting.
