# Known Limits

## Legal/Safety Limits

### Content Generation
- **No illegal content**: System will refuse to generate illegal content
- **No harmful content**: System will refuse to generate harmful/dangerous content
- **No impersonation**: System will not impersonate others without permission

### Execution Limits
- **No irreversible actions without approval**: Payments, deletions require explicit approval
- **No actions on behalf of others**: System only acts on user's own accounts
- **No automated trading**: System will not execute financial trades

## Technical Limits

### Rate Limits
- **API calls**: 100 requests/minute per user
- **Model calls**: Based on plan tier
- **Database queries**: 1000 queries/minute per user

### Execution Limits
- **Concurrent executions**: 5 per user
- **Execution timeout**: 5 minutes per step
- **Max steps per plan**: 50 steps

### Browser Operator
- **Max tabs**: 5 concurrent tabs
- **Max retries**: 3 per action
- **CAPTCHA handling**: Manual only (system pauses)

### Connector Limits
- **Gmail**: 100 emails/day (free), unlimited (pro)
- **Calendar**: 50 events/day (free), unlimited (pro)
- **Slack**: 100 messages/day (free), unlimited (pro)

## Platform Limits

### Supabase
- **Database size**: 500MB (free), 8GB (pro)
- **API requests**: 50K/month (free), 500K/month (pro)
- **Storage**: 1GB (free), 100GB (pro)

### Vercel
- **Bandwidth**: 100GB/month (free), unlimited (pro)
- **Function execution**: 100GB-hours/month (free), unlimited (pro)

### OpenAI
- **Rate limits**: Based on API tier
- **Token limits**: Based on model
- **Cost**: Pay-per-use

## User Limits

### Free Tier
- **Actions/day**: 10
- **Connectors**: 2
- **Browser execution**: Limited
- **Support**: Community only

### Pro Tier
- **Actions/day**: Unlimited
- **Connectors**: Unlimited
- **Browser execution**: Full access
- **Support**: Email support

### Enterprise Tier
- **Custom limits**: Negotiated
- **Dedicated support**: 24/7
- **SLA**: 99.9% uptime

## Honest Limitations

### What We Can't Do
- **CAPTCHA solving**: Requires manual completion
- **2FA codes**: Requires manual entry
- **Complex multi-step workflows**: May require human intervention
- **Real-time coordination**: Limited by API rate limits

### What We're Working On
- **Better CAPTCHA handling**: Automated detection and pause
- **More connectors**: Expanding connector library
- **Faster execution**: Performance improvements
- **Better error handling**: More graceful failures

## Reporting Issues

If you encounter a limit or issue:
1. Check this document first
2. Check status page: `/status`
3. Contact support: support@executeos.com
4. Report bug: `/feedback`
