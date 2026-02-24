# Twilio Setup Instructions

## Quick Setup

Add these to your `.env.local` file:

```bash
# Twilio Account SID (you provided this)
TWILIO_ACCOUNT_SID=6afa180643e68db030012e0905d45ea9

# Twilio Auth Token (get from Twilio Console)
TWILIO_AUTH_TOKEN=your_auth_token_here

# Twilio Phone Number (get from Twilio Console, E.164 format)
TWILIO_PHONE_NUMBER=+18504679287

# Twilio Webhook Secret (optional, for webhook signature validation)
TWILIO_WEBHOOK_SECRET=your_webhook_secret_here

# Application URL (for webhooks)
NEXT_PUBLIC_API_URL=http://localhost:3000
# For production: https://your-domain.com
```

## Steps to Complete Setup

### 1. Get Your Auth Token

1. Go to https://console.twilio.com/
2. Your **Auth Token** is on the dashboard (click "show" to reveal it)
3. Copy it and add to `.env.local` as `TWILIO_AUTH_TOKEN`

### 2. Get a Phone Number

1. In Twilio Console, go to **Phone Numbers** → **Buy a number**
2. Select a number with **Voice** capabilities
3. Copy the number in **E.164 format** (e.g., `+1234567890`)
4. Add to `.env.local` as `TWILIO_PHONE_NUMBER`

### 3. Set Application URL

For local development:
```bash
NEXT_PUBLIC_API_URL=http://localhost:3000
```

For production:
```bash
NEXT_PUBLIC_API_URL=https://your-domain.com
```

### 4. Configure Webhooks (Production Only)

When deploying to production, configure these webhook URLs in Twilio Console:

- Status Callback: `https://your-domain.com/api/voice/status-callback`
- Recording Callback: `https://your-domain.com/api/voice/recording-callback`
- DTMF Callback: `https://your-domain.com/api/voice/dtmf-callback`
- Voicemail Callback: `https://your-domain.com/api/voice/voicemail-callback`
- Transcription Callback: `https://your-domain.com/api/voice/transcription-callback`

## Verify Setup

After adding all variables, restart your dev server:

```bash
npm run dev
```

Test by making a phone call through ExecuteOS.

## Security Notes

⚠️ **Important**:
- Never commit `.env.local` to git
- Keep your Auth Token secret
- Rotate tokens if exposed
- Use test credentials for development

## Cost Estimates

- **Phone Number**: ~$1-2/month
- **Voice Calls**: ~$0.013-0.02/minute (varies by country)
- **Recording**: ~$0.0025/minute
- **Transcription**: ~$0.05/minute

## Support

- Twilio Docs: https://www.twilio.com/docs
- Twilio Support: https://support.twilio.com/
