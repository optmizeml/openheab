# How to Find or Create Google Client Secret

## Yes, You Need the Client Secret! ⚠️

The client secret is **required** for Gmail OAuth to work. Without it, the OAuth flow will fail.

## Option 1: Find Existing Secret

### Step-by-Step:

1. **Go to Google Cloud Console**
   - Visit: https://console.cloud.google.com/
   - Select your project

2. **Navigate to Credentials**
   - Go to **APIs & Services** → **Credentials**
   - Find your OAuth 2.0 Client ID: `495593962734-vo4h2shrcur56h7lsvmsr6hv2rfj3d82.apps.googleusercontent.com`

3. **Click on the Client ID** to open details

4. **Look for "Client secret"**
   - It might say "Client secret" with a **Show** or **Reveal** button
   - Click to reveal it
   - Copy the secret (it looks like: `GOCSPX-xxxxxxxxxxxxxxxxxxxxx`)

### If You Can't See It:

The secret is only shown **once** when first created. If you can't see it, you need to:

## Option 2: Create New Credentials

### Step-by-Step:

1. **Go to Credentials Page**
   - Google Cloud Console → **APIs & Services** → **Credentials**

2. **Create New OAuth 2.0 Client**
   - Click **+ CREATE CREDENTIALS** → **OAuth client ID**
   - If prompted, configure OAuth consent screen first

3. **Configure OAuth Consent Screen** (if needed)
   - User Type: **External** (or Internal if using Google Workspace)
   - App name: Your app name
   - User support email: Your email
   - Developer contact: Your email
   - Click **Save and Continue**
   - Scopes: Add `gmail.send`, `gmail.readonly`, `calendar.events`, `calendar.readonly`
   - Test users: Add your email (if in testing mode)
   - Click **Save and Continue** → **Back to Dashboard**

4. **Create OAuth Client ID**
   - Application type: **Web application**
   - Name: "Gmail Integration" (or any name)
   - **Authorized redirect URIs**: Add:
     - `http://localhost:3000/api/auth/google/callback` (development)
     - `https://your-domain.com/api/auth/google/callback` (production)
   - Click **Create**

5. **Copy Both Credentials**
   - **Client ID**: Copy this (you'll get a new one)
   - **Client Secret**: Copy this immediately (shown only once!)
   - ⚠️ **IMPORTANT**: Save the secret somewhere safe - you won't see it again!

6. **Update Your Code**
   - Update `.env.local` with the new Client ID and Secret
   - Update redirect URIs in Google Console if needed

## Option 3: Reset Existing Secret

If you have the credentials but lost the secret:

1. Go to your OAuth 2.0 Client ID in Google Cloud Console
2. Click **Reset Secret** or **Regenerate Secret**
3. Copy the new secret immediately
4. Update `.env.local` with the new secret

## What the Secret Looks Like

The client secret format is:
```
GOCSPX-xxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

It's a long string starting with `GOCSPX-` followed by random characters.

## After Getting the Secret

1. **Add to `.env.local`**:
   ```bash
   GOOGLE_CLIENT_SECRET=GOCSPX-your-actual-secret-here
   ```

2. **Verify Redirect URIs** are set in Google Console:
   - `http://localhost:3000/api/auth/google/callback`
   - Your production URL (if applicable)

3. **Enable Required APIs**:
   - Gmail API
   - Google Calendar API (optional)

4. **Test the Connection**:
   - Start dev server: `npm run dev`
   - Try connecting Google account
   - Should work now!

## Troubleshooting

### "Invalid client" error
- Check Client ID and Secret match exactly (no extra spaces)
- Verify you're using the correct credentials

### "Redirect URI mismatch"
- Ensure redirect URI in `.env.local` matches exactly what's in Google Console
- Check for http vs https, trailing slashes, etc.

### Still can't find it?
- Create new credentials (Option 2 above)
- Make sure to copy the secret immediately when created
- Save it in a password manager or secure location
