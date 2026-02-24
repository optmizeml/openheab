# Reply Polling Cron Job Setup

## Overview
The reply polling cron job checks Gmail threads for replies to sent emails from GET_CLIENTS goals. It runs every 60-120 seconds and automatically qualifies leads and sends calendly links.

## Endpoint
`POST /api/cron/poll-replies`

## Authentication
Requires `Authorization: Bearer {CRON_SECRET}` header where `CRON_SECRET` matches your environment variable.

## Setup Options

### Option 1: Vercel Cron (Recommended)
If deploying to Vercel, add to `vercel.json`:

```json
{
  "crons": [
    {
      "path": "/api/cron/poll-replies",
      "schedule": "*/2 * * * *"
    }
  ]
}
```

This runs every 2 minutes. Adjust schedule as needed (e.g., `*/1 * * * *` for every minute).

**Important**: Set `CRON_SECRET` in Vercel environment variables.

### Option 2: External Cron Service
Use a service like:
- **Cron-job.org**: Free cron service
- **EasyCron**: Cron job scheduler
- **GitHub Actions**: Scheduled workflows

Example curl command:
```bash
curl -X POST https://your-domain.com/api/cron/poll-replies \
  -H "Authorization: Bearer your-cron-secret"
```

### Option 3: Self-hosted Cron
If self-hosting, use system cron:

```bash
# Add to crontab (runs every 2 minutes)
*/2 * * * * curl -X POST http://localhost:3000/api/cron/poll-replies -H "Authorization: Bearer your-cron-secret"
```

## Environment Variable
Set `CRON_SECRET` in your environment:
```bash
CRON_SECRET=your-random-secret-string-here
```

Generate a secure secret:
```bash
openssl rand -hex 32
```

## Monitoring
The cron job returns JSON with:
- `checked`: Number of email threads checked
- `replies`: Number of new replies found

Monitor logs for errors or unexpected behavior.

## Frequency Recommendations
- **Development**: Every 2-5 minutes (60-300 seconds)
- **Production**: Every 1-2 minutes (60-120 seconds)

More frequent polling = faster reply detection but higher API usage.

## Gmail API Quotas
Gmail API has quotas:
- **Per user per second**: 250 quota units
- **Per user per day**: 1,000,000,000 quota units

Each thread.get() call uses ~5 quota units, so you can safely poll hundreds of threads per minute.

## Troubleshooting

### 401 Unauthorized
- Check `CRON_SECRET` matches environment variable
- Verify Authorization header format: `Bearer {secret}`

### No replies detected
- Verify Gmail OAuth tokens are valid
- Check that `sent_emails` table has records with `gmail_thread_id`
- Verify threads exist in Gmail

### Rate limiting
- Reduce polling frequency
- Check Gmail API quota usage in Google Cloud Console
