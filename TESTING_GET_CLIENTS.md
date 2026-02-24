# 🧪 Testing GET_CLIENTS Gmail Integration

## Step 1: Dev Server ✅
Dev server is starting. Wait for it to be ready (usually shows "Ready" message).

Once ready, open: **http://localhost:3000**

## Step 2: Connect Google Account

### Option A: Via Settings Page
1. Navigate to: **http://localhost:3000/settings**
2. Click on **"Integrations"** tab
3. Find **"Google (Gmail + Calendar)"** section
4. Click **"Connect"** button
5. You'll be redirected to Google to authorize
6. Grant permissions for Gmail and Calendar
7. You'll be redirected back to your app

### Option B: Via Home Page (if shown)
- If you see an onboarding checklist on the home page
- Click "Go to Settings" next to "Connect Google"
- Follow steps above

### Verify Connection
- After connecting, you should see "Connected" badge
- Check that your email appears next to Google

## Step 3: Test GET_CLIENTS Flow

### Navigate to Start Form
Go to: **http://localhost:3000/goal/get-clients/start**

### Fill Out the Form

**Required Fields:**
- **Offer**: "Automated email marketing that saves 10 hours/week"
- **Ideal Customer**: "Small business owners with 5-50 employees"
- **Leads**: Paste test emails (one per line or CSV):
  ```
  test1@example.com,Test User 1,Test Company
  test2@example.com,Test User 2,Another Company
  test3@example.com
  ```

**Optional:**
- **Calendly Link**: `https://cal.com/yourname` (if you have one)

### Click "Start"
- The form will submit
- You'll be redirected to `/goals/[id]` (the goal execution page)

## Step 4: Monitor Live Feed

### What to Watch For

On the goal execution page (`/goals/[id]`), you should see:

1. **Initial Events:**
   - `Starting client acquisition via email`
   - `Loading leads...`
   - `Loaded X leads`
   - `Drafting personalized emails...`
   - `Drafted X emails`
   - `Email draft created for [email]` (for each lead)

2. **Sending Events:**
   - `Sending emails via Gmail...`
   - `Email sent to [email]` (for each successful send)
   - `Send failed: [email]` (if any fail)

3. **Metrics (Counters):**
   - `leads_loaded`: Number of leads parsed
   - `emails_sent`: Number of emails successfully sent

### Check Gmail
- Open your Gmail account
- Check **Sent** folder
- You should see the emails that were sent
- Verify they look correct (subject, body, personalization)

## Step 5: Test Reply Polling (Optional)

### Send a Test Reply
1. Reply to one of the sent emails from the test address
2. Wait 1-2 minutes (cron job runs every 2 minutes)
3. Refresh the goal page
4. Look for:
   - `Reply received from [email]` event
   - `Lead qualified: [email]` event (if reply contains positive keywords)
   - `Calendly link sent to [email]` event (if qualified and calendly link provided)

### Metrics to Check
- `replies_received`: Should increment
- `qualified_leads`: Should increment if reply is positive
- `call_links_sent`: Should increment if calendly link was sent

## Troubleshooting

### "Gmail not connected" Error
- Go back to Settings → Integrations
- Verify Google shows "Connected"
- If not, reconnect

### "No leads provided" Error
- Make sure you pasted leads in the form
- Format: one per line or CSV (`email,name,company`)
- At least one email must be valid

### Emails Not Sending
- Check browser console for errors
- Check server logs
- Verify Gmail API is enabled in Google Cloud Console
- Check Gmail API quotas

### No Events Appearing
- Refresh the page
- Check browser console for errors
- Verify database migration ran (`sent_emails` table exists)

### Cron Job Not Running
- Cron only runs on Vercel (production)
- For local testing, replies won't be detected automatically
- You can manually trigger: `POST /api/cron/poll-replies` with `Authorization: Bearer {CRON_SECRET}`

## Expected Flow

```
1. User fills form → Clicks Start
2. Goal created → Status: "running"
3. Leads loaded → Event: "lead_loaded"
4. Emails drafted → Events: "email_draft_created" (per email)
5. Emails sent → Events: "email_sent" (per email)
6. Metrics updated → "emails_sent" counter increments
7. (Later) Reply detected → Event: "reply_received"
8. (If qualified) Calendly sent → Event: "call_link_sent"
```

## Success Indicators

✅ **Form submits successfully**
✅ **Redirected to `/goals/[id]`**
✅ **Events appear in live feed**
✅ **Emails appear in Gmail Sent folder**
✅ **Metrics counters update**
✅ **No errors in console or logs**

## Next Steps After Testing

1. ✅ Verify emails are being sent
2. ✅ Check email content looks good
3. ✅ Test with real leads (if ready)
4. ✅ Deploy to production
5. ✅ Set up production cron job
6. ✅ Monitor production metrics

---

**Ready to test?** Start with Step 1 and work through each step!
