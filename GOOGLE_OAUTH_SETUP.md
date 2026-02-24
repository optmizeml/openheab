# Google OAuth Setup for GET_CLIENTS

## ✅ Current Status

**Google Client ID**: `495593962734-vo4h2shrcur56h7lsvmsr6hv2rfj3d82.apps.googleusercontent.com`

This has been added to your `.env.local` file.

## ⚠️ Still Needed

### 1. Google Client Secret
You need to get your **Google Client Secret** from Google Cloud Console:

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Select your project
3. Navigate to **APIs & Services** → **Credentials**
4. Find your OAuth 2.0 Client ID
5. Click to view details
6. Copy the **Client Secret**
7. Add it to `.env.local`:
   ```bash
   GOOGLE_CLIENT_SECRET=your-actual-secret-here
   ```

### 2. Configure Redirect URI in Google Console

Make sure these redirect URIs are authorized in Google Cloud Console:

**Development**:
```
http://localhost:3000/api/auth/google/callback
```

**Production** (replace with your domain):
```
https://your-domain.com/api/auth/google/callback
```

**How to add**:
1. Go to Google Cloud Console → **APIs & Services** → **Credentials**
2. Click on your OAuth 2.0 Client ID
3. Under **Authorized redirect URIs**, click **ADD URI**
4. Add both development and production URLs
5. Click **SAVE**

### 3. Enable Required APIs

Make sure these APIs are enabled in Google Cloud Console:

1. **Gmail API** - Required for sending emails and reading replies
2. **Google Calendar API** - Required for calendar integration (optional but recommended)

**How to enable**:
1. Go to **APIs & Services** → **Library**
2. Search for "Gmail API" and click **Enable**
3. Search for "Google Calendar API" and click **Enable**

### 4. Required OAuth Scopes

The app requests these scopes (already configured in code):
- `https://www.googleapis.com/auth/gmail.readonly` - Read Gmail
- `https://www.googleapis.com/auth/gmail.send` - Send emails
- `https://www.googleapis.com/auth/calendar.readonly` - Read calendar
- `https://www.googleapis.com/auth/calendar.events` - Manage calendar events

These are automatically requested when users connect their Google account.

## Environment Variables Summary

Your `.env.local` should have:

```bash
# Google OAuth
GOOGLE_CLIENT_ID=495593962734-vo4h2shrcur56h7lsvmsr6hv2rfj3d82.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-secret-here  # ⚠️ Get from Google Console
GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback

# Cron Secret
CRON_SECRET=93a2bcebb0e046ebd5521bcbccb236f511a59fdf2ec86cbd441ec02130bcbe54
```

## For Production (Vercel)

When deploying to production, add the same variables to Vercel:

1. Go to Vercel Dashboard → Your Project → **Settings** → **Environment Variables**
2. Add:
   - `GOOGLE_CLIENT_ID` (same value)
   - `GOOGLE_CLIENT_SECRET` (same value)
   - `GOOGLE_REDIRECT_URI` (use production URL: `https://your-domain.com/api/auth/google/callback`)
   - `CRON_SECRET` (same value)

## Testing

After setting up:

1. **Start dev server**: `npm run dev`
2. **Connect Google account**: Navigate to OAuth connection page
3. **Authorize**: Grant Gmail and Calendar permissions
4. **Test GET_CLIENTS**: Go to `/goal/get-clients/start` and create a goal

## Troubleshooting

### "Invalid client" error
- Check `GOOGLE_CLIENT_ID` matches Google Console
- Verify redirect URI is authorized in Google Console

### "Redirect URI mismatch" error
- Ensure redirect URI in `.env.local` matches exactly what's in Google Console
- Check for trailing slashes or protocol mismatches (http vs https)

### "Access denied" error
- Verify required APIs are enabled (Gmail API, Calendar API)
- Check OAuth consent screen is configured

### Gmail not sending
- Verify Gmail API is enabled
- Check OAuth scopes include `gmail.send`
- Verify user authorized Gmail access

## Next Steps

1. ✅ Google Client ID added to `.env.local`
2. ⚠️ Get Google Client Secret from Google Console
3. ⚠️ Add redirect URIs in Google Console
4. ⚠️ Enable Gmail API and Calendar API
5. ⚠️ Test OAuth connection
6. ⚠️ Test GET_CLIENTS flow
