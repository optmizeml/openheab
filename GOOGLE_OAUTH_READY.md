# ✅ Google OAuth Configuration Complete!

## All Credentials Configured

Your `.env.local` now has all required Google OAuth credentials:

```bash
GOOGLE_CLIENT_ID=xxxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-xxxxx
GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback
CRON_SECRET=your-cron-secret
```

## ✅ What's Complete

- [x] Google Client ID configured
- [x] Google Client Secret configured
- [x] Redirect URI configured
- [x] Cron Secret configured

## ⚠️ Final Steps Before Testing

### 1. Verify Redirect URI in Google Console

Make sure this redirect URI is authorized in Google Cloud Console:

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Navigate to **APIs & Services** → **Credentials**
3. Click on your OAuth 2.0 Client ID
4. Under **Authorized redirect URIs**, verify you have:
   - `http://localhost:3000/api/auth/google/callback` (for development)
   - `https://your-production-domain.com/api/auth/google/callback` (for production)

If not present, **ADD URI** and save.

### 2. Enable Required APIs

Make sure these APIs are enabled:

1. Go to **APIs & Services** → **Library**
2. Search and enable:
   - ✅ **Gmail API** (required)
   - ✅ **Google Calendar API** (optional but recommended)

### 3. Configure OAuth Consent Screen (if not done)

1. Go to **APIs & Services** → **OAuth consent screen**
2. Configure:
   - User Type: External (or Internal for Google Workspace)
   - App name, support email, etc.
   - Scopes: Add `gmail.send`, `gmail.readonly`, `calendar.events`, `calendar.readonly`
   - Test users: Add your email (if in testing mode)

## 🚀 Ready to Test!

### Test OAuth Connection

1. **Start dev server**:
   ```bash
   npm run dev
   ```

2. **Navigate to OAuth connection page** in your app

3. **Click "Connect Google Account"**

4. **Authorize** - You should be redirected to Google, then back to your app

5. **Verify** - Check that Gmail connection is successful

### Test GET_CLIENTS Flow

1. **Go to**: `http://localhost:3000/goal/get-clients/start`

2. **Fill out form**:
   - Offer: "Test service"
   - Ideal Customer: "Test customers"
   - Leads: `test@example.com` (or real test email)
   - Calendly Link: (optional)

3. **Click Start**

4. **Monitor** at `/goals/[id]`:
   - Watch for `lead_loaded` event
   - Watch for `email_draft_created` events
   - Watch for `email_sent` events
   - Check Gmail Sent folder to verify emails

5. **Test Reply Polling**:
   - Reply to a sent email
   - Wait 1-2 minutes for cron job
   - Check for `reply_received` event
   - If qualified, check for `call_link_sent` event

## 📋 Checklist

Before testing, verify:

- [x] Google Client ID in `.env.local`
- [x] Google Client Secret in `.env.local`
- [x] Redirect URI in `.env.local`
- [ ] Redirect URI authorized in Google Console
- [ ] Gmail API enabled
- [ ] Calendar API enabled (optional)
- [ ] OAuth consent screen configured
- [ ] Database migration run (`011_get_clients_gmail.sql`)
- [ ] Dev server running

## 🐛 Troubleshooting

### "Redirect URI mismatch"
- Check redirect URI in `.env.local` matches exactly what's in Google Console
- No trailing slashes, correct protocol (http vs https)

### "Invalid client"
- Verify Client ID and Secret are correct (no extra spaces)
- Check you're using the right credentials

### "Access denied" or "Scope not authorized"
- Verify Gmail API is enabled
- Check OAuth consent screen has required scopes
- If in testing mode, ensure your email is in test users

### Gmail not sending
- Verify OAuth connection successful
- Check Gmail API quotas in Google Cloud Console
- Verify scopes include `gmail.send`

## 🎉 Next Steps

1. ✅ Credentials configured
2. ⚠️ Verify redirect URI in Google Console
3. ⚠️ Enable Gmail API
4. ⚠️ Run database migration
5. ⚠️ Test OAuth connection
6. ⚠️ Test GET_CLIENTS flow

You're almost there! Just verify the redirect URI and enable the APIs, then you can start testing.
