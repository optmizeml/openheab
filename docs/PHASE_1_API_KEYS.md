# Phase 1 - Required API Keys & Environment Variables

This document lists all API keys and environment variables required for Phase 1 (1A, 1B, 1C) implementation.

## Phase 1A: Phone Calling (Twilio Voice)

### Required Environment Variables

```bash
# Twilio Account Credentials
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_auth_token_here
TWILIO_PHONE_NUMBER=+1234567890  # Your Twilio phone number in E.164 format

# Application URL (for webhooks)
NEXT_PUBLIC_API_URL=https://your-domain.com
# OR for local development:
NEXT_PUBLIC_API_URL=http://localhost:3000
```

### How to Get Twilio Credentials

1. **Sign up for Twilio**: https://www.twilio.com/try-twilio
2. **Get Account SID and Auth Token**:
   - Go to Twilio Console: https://console.twilio.com/
   - Your Account SID and Auth Token are on the dashboard
3. **Get a Phone Number**:
   - Go to Phone Numbers → Buy a number
   - Select a number with Voice capabilities
   - Copy the number in E.164 format (e.g., +1234567890)

### Twilio Webhook URLs

Twilio will call these endpoints (configure in Twilio Console):
- Status Callback: `https://your-domain.com/api/voice/status-callback`
- Recording Callback: `https://your-domain.com/api/voice/recording-callback`
- DTMF Callback: `https://your-domain.com/api/voice/dtmf-callback`
- Voicemail Callback: `https://your-domain.com/api/voice/voicemail-callback`
- Transcription Callback: `https://your-domain.com/api/voice/transcription-callback`

---

## Phase 1B: Social APIs

### LinkedIn

**No API keys required** - Uses browser operator with local session or assisted mode.

**Optional (Future)**: LinkedIn API OAuth
- Client ID and Client Secret from LinkedIn Developer Portal
- OAuth redirect URL: `https://your-domain.com/api/auth/linkedin/callback`

### Twitter/X

**Optional**: Twitter API v2 credentials (for native API posting)
```bash
TWITTER_API_KEY=your_api_key
TWITTER_API_SECRET=your_api_secret
TWITTER_ACCESS_TOKEN=your_access_token
TWITTER_ACCESS_TOKEN_SECRET=your_access_token_secret
```

**How to Get Twitter API Credentials**:
1. Apply for Twitter Developer Account: https://developer.twitter.com/
2. Create an app in the Developer Portal
3. Generate API keys and access tokens
4. Note: Twitter API access may require approval

**Fallback**: Browser operator (no API keys needed)

### Instagram

**No API keys required** - Uses assisted mode or local operator (with user risk acceptance).

**Note**: Instagram has strict automation policies. Manual posting via assisted mode is recommended.

### Facebook

**No API keys required** - Uses browser operator or assisted mode.

**Optional (Future)**: Facebook Graph API
- App ID and App Secret from Facebook Developers
- OAuth redirect URL: `https://your-domain.com/api/auth/facebook/callback`

---

## Phase 1C: PPTX/DOCX Full Fidelity

### No API Keys Required

DOCX and PPTX creation use local libraries (`docx` and `pptxgenjs`) and do not require external API keys.

**Dependencies** (already installed):
- `docx` - DOCX file creation
- `pptxgenjs` - PPTX file creation

---

## Summary: Required vs Optional

### ✅ Required (Must Have)

1. **Twilio** (Phase 1A):
   - `TWILIO_ACCOUNT_SID`
   - `TWILIO_AUTH_TOKEN`
   - `TWILIO_PHONE_NUMBER`
   - `NEXT_PUBLIC_API_URL`

### ⚠️ Optional (Nice to Have)

1. **Twitter API** (Phase 1B):
   - `TWITTER_API_KEY`
   - `TWITTER_API_SECRET`
   - `TWITTER_ACCESS_TOKEN`
   - `TWITTER_ACCESS_TOKEN_SECRET`
   - *Note: Falls back to browser operator if not provided*

2. **LinkedIn OAuth** (Phase 1B - Future):
   - `LINKEDIN_CLIENT_ID`
   - `LINKEDIN_CLIENT_SECRET`
   - *Note: Currently uses browser operator*

3. **Facebook OAuth** (Phase 1B - Future):
   - `FACEBOOK_APP_ID`
   - `FACEBOOK_APP_SECRET`
   - *Note: Currently uses browser operator*

### ❌ Not Required

- **Instagram**: No API keys (uses assisted mode)
- **DOCX/PPTX**: No API keys (uses local libraries)

---

## Environment Variable Setup

### For Local Development

Create `.env.local`:
```bash
# Twilio (Required)
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_auth_token_here
TWILIO_PHONE_NUMBER=+1234567890
NEXT_PUBLIC_API_URL=http://localhost:3000

# Twitter (Optional)
TWITTER_API_KEY=your_api_key
TWITTER_API_SECRET=your_api_secret
TWITTER_ACCESS_TOKEN=your_access_token
TWITTER_ACCESS_TOKEN_SECRET=your_access_token_secret
```

### For Production (Vercel)

Add these in Vercel Dashboard → Settings → Environment Variables:

1. Go to your project in Vercel
2. Settings → Environment Variables
3. Add each variable for Production, Preview, and Development environments

### For Supabase

If using Supabase environment variables, add to Supabase Dashboard → Project Settings → Environment Variables.

---

## Verification

### Test Twilio Setup

```bash
# Check if Twilio credentials are set
echo $TWILIO_ACCOUNT_SID
echo $TWILIO_AUTH_TOKEN
echo $TWILIO_PHONE_NUMBER
```

### Test API URL

```bash
# Verify webhook URL is accessible
curl https://your-domain.com/api/voice/twiml?script=test
```

---

## Cost Estimates

### Twilio
- **Phone Number**: ~$1-2/month
- **Voice Calls**: ~$0.013-0.02/minute (varies by country)
- **Recording**: ~$0.0025/minute
- **Transcription**: ~$0.05/minute

### Twitter API
- **Free Tier**: Limited (varies by plan)
- **Paid Plans**: Starting at $100/month

### LinkedIn/Facebook
- **OAuth**: Free (if implemented)

---

## Security Notes

1. **Never commit API keys to git** - Use `.env.local` and add to `.gitignore`
2. **Rotate keys regularly** - Especially if exposed
3. **Use environment-specific keys** - Different keys for dev/staging/prod
4. **Restrict API key permissions** - Only grant necessary scopes
5. **Monitor usage** - Set up alerts for unusual activity

---

## Support

If you need help obtaining API keys:
- **Twilio**: https://support.twilio.com/
- **Twitter**: https://developer.twitter.com/en/support
- **LinkedIn**: https://www.linkedin.com/help/linkedin
- **Facebook**: https://developers.facebook.com/support/

---

**Last Updated**: Phase 1 Complete
**Status**: ✅ All required keys documented
