# GET_CLIENTS Gmail Setup Guide

## Step 1: Run Database Migration

### Option A: Using Supabase Dashboard (Recommended)
1. Go to your Supabase project dashboard
2. Navigate to **SQL Editor**
3. Copy the contents of `supabase/migrations/011_get_clients_gmail.sql`
4. Paste and execute the SQL

### Option B: Using Supabase CLI
```bash
# If you have Supabase CLI installed
supabase migration up
```

### Option C: Direct SQL Execution
Run this SQL in your Supabase SQL Editor:

```sql
-- GET_CLIENTS Gmail Integration
-- Tracks sent emails for reply polling and qualification

-- Sent Emails: Track emails sent via GET_CLIENTS goals
CREATE TABLE IF NOT EXISTS public.sent_emails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  to_email TEXT NOT NULL,
  to_name TEXT,
  to_company TEXT,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  gmail_message_id TEXT,
  gmail_thread_id TEXT,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reply_received_at TIMESTAMPTZ,
  reply_body TEXT,
  qualified BOOLEAN DEFAULT FALSE,
  calendly_link_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sent_emails_goal_id ON public.sent_emails(goal_id);
CREATE INDEX idx_sent_emails_user_id ON public.sent_emails(user_id);
CREATE INDEX idx_sent_emails_gmail_thread_id ON public.sent_emails(gmail_thread_id);
CREATE INDEX idx_sent_emails_reply_received ON public.sent_emails(reply_received_at) WHERE reply_received_at IS NULL;
CREATE INDEX idx_sent_emails_qualified ON public.sent_emails(qualified) WHERE qualified = FALSE;

-- RLS Policies
ALTER TABLE public.sent_emails ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own sent emails" ON public.sent_emails
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create own sent emails" ON public.sent_emails
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own sent emails" ON public.sent_emails
  FOR UPDATE USING (auth.uid() = user_id);
```

## Step 2: Set Environment Variables

### Required Variables

Add these to your `.env.local` (development) and Vercel environment variables (production):

```bash
# Gmail OAuth (Required for GET_CLIENTS)
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-client-secret
GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback

# Cron Secret (Required for reply polling)
CRON_SECRET=93a2bcebb0e046ebd5521bcbccb236f511a59fdf2ec86cbd441ec02130bcbe54
```

**Note**: The `CRON_SECRET` above is a generated secure secret. You can generate your own with:
```bash
openssl rand -hex 32
```

### For Production (Vercel)
1. Go to your Vercel project settings
2. Navigate to **Environment Variables**
3. Add all three variables:
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `GOOGLE_REDIRECT_URI` (use your production URL)
   - `CRON_SECRET`

## Step 3: Configure Cron Job

The cron job is already configured in `vercel.json` to run every 2 minutes:

```json
{
  "path": "/api/cron/poll-replies",
  "schedule": "*/2 * * * *"
}
```

**After deploying to Vercel**, the cron job will automatically start running.

### Verify Cron Job
1. Deploy to Vercel
2. Check Vercel dashboard → **Cron Jobs** section
3. You should see `/api/cron/poll-replies` listed

## Step 4: Connect Gmail Account

1. Start your development server: `npm run dev`
2. Navigate to your app
3. Go to settings/integrations (or wherever OAuth connection is)
4. Click "Connect Google Account"
5. Authorize Gmail access (scopes: `gmail.readonly`, `gmail.send`)

## Step 5: Test the Flow

### 1. Start a GET_CLIENTS Goal
1. Navigate to `/goal/get-clients/start`
2. Fill out the form:
   - **Offer**: "Automated email marketing that saves 10 hours/week"
   - **Ideal Customer**: "Small business owners with 5-50 employees"
   - **Leads**: Paste test emails (one per line or CSV format):
     ```
     test1@example.com,Test User 1,Test Company
     test2@example.com,Test User 2,Another Company
     test3@example.com
     ```
   - **Calendly Link** (optional): `https://cal.com/yourname`
3. Click "Start"

### 2. Monitor Live Feed
1. You'll be redirected to `/goals/[id]`
2. Watch the live event feed for:
   - `lead_loaded` - Leads parsed
   - `email_draft_created` - Emails drafted
   - `email_sent` - Emails sent via Gmail
   - `reply_received` - Replies detected (after cron runs)
   - `qualified_lead` - Lead qualified
   - `call_link_sent` - Calendly link sent

### 3. Check Metrics
On the goal page, you'll see counters for:
- `leads_loaded`
- `emails_sent`
- `replies_received`
- `qualified_leads`
- `call_links_sent`

### 4. Test Reply Polling
1. Send a test email to one of your test addresses
2. Reply to that email from the test address
3. Wait 1-2 minutes for cron job to run
4. Check the goal page - you should see `reply_received` event
5. If reply contains positive keywords, you'll see `qualified_lead` and `call_link_sent`

## Troubleshooting

### Migration Issues
- **Error: table already exists**: The migration may have already run. Check if `sent_emails` table exists.
- **Error: permission denied**: Ensure you're using a service role key or have proper permissions.

### Cron Job Not Running
- Check Vercel dashboard → Cron Jobs
- Verify `CRON_SECRET` is set in environment variables
- Check Vercel function logs for errors
- Ensure the route is deployed: `/api/cron/poll-replies`

### Gmail Not Sending
- Verify Gmail OAuth is connected
- Check Gmail API quotas in Google Cloud Console
- Verify `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are correct
- Check that OAuth scopes include `gmail.send`

### No Replies Detected
- Verify emails were actually sent (check Gmail Sent folder)
- Ensure `gmail_thread_id` is stored in `sent_emails` table
- Check that replies are in the same thread
- Verify cron job is running (check Vercel logs)

### Rate Limiting
- Daily cap: 50 emails per user per day
- Per run: 10 emails max
- If hitting limits, wait 24 hours or adjust limits in code

## Next Steps

1. ✅ Run migration
2. ✅ Set environment variables
3. ✅ Deploy to Vercel (cron auto-configures)
4. ✅ Connect Gmail account
5. ✅ Test with real leads
6. ✅ Monitor metrics and events

## Support

If you encounter issues:
1. Check Vercel function logs
2. Check Supabase logs
3. Verify all environment variables are set
4. Check Gmail API quotas in Google Cloud Console
