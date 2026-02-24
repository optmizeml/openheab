# ExecuteOS Security Policy

**Last Updated:** 2026-01-30  
**Status:** ✅ Production Ready

---

## Overview

This document outlines security practices, key rotation procedures, and environment variable management for ExecuteOS.

---

## Environment Variables

### Required Variables

**Database:**
- `DATABASE_URL` - Supabase connection string
- `SUPABASE_URL` - Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` - Service role key (server-side only)

**Authentication:**
- `NEXT_PUBLIC_SUPABASE_URL` - Public Supabase URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` - Public anonymous key

**OAuth Providers:**
- `GOOGLE_CLIENT_ID` - Google OAuth client ID
- `GOOGLE_CLIENT_SECRET` - Google OAuth client secret
- `GOOGLE_REDIRECT_URI` - Google OAuth redirect URI
- `SLACK_CLIENT_ID` - Slack OAuth client ID
- `SLACK_CLIENT_SECRET` - Slack OAuth client secret
- `SLACK_REDIRECT_URI` - Slack OAuth redirect URI
- `ZOOM_CLIENT_ID` - Zoom OAuth client ID
- `ZOOM_CLIENT_SECRET` - Zoom OAuth client secret
- `ZOOM_REDIRECT_URI` - Zoom OAuth redirect URI
- `SALESFORCE_CLIENT_ID` - Salesforce OAuth client ID
- `SALESFORCE_CLIENT_SECRET` - Salesforce OAuth client secret
- `SALESFORCE_REDIRECT_URI` - Salesforce OAuth redirect URI

**Payments:**
- `STRIPE_SECRET_KEY` - Stripe secret key (server-side only)
- `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` - Stripe publishable key
- `STRIPE_WEBHOOK_SECRET` - Stripe webhook secret
- `NEXT_PUBLIC_STRIPE_PRO_PRICE_ID` - Pro plan price ID
- `NEXT_PUBLIC_STRIPE_ELITE_PRICE_ID` - Elite plan price ID

**AI/LLM:**
- `OPENAI_API_KEY` - OpenAI API key (server-side only)
- `GOOGLE_AI_API_KEY` - Google AI API key (if used)

**Other:**
- `CRON_SECRET` - Secret for cron job authentication
- `SENTRY_DSN` - Sentry error tracking DSN
- `NEXT_PUBLIC_APP_URL` - Application URL

---

## Key Rotation Procedures

### OAuth Client Secrets

**Frequency:** Every 90 days or if compromised

**Procedure:**
1. Generate new client secret in provider dashboard
2. Update environment variable in Vercel
3. Deploy new version
4. Verify OAuth flow works
5. Revoke old secret after 7 days

**Providers:**
- Google Cloud Console
- Slack API Dashboard
- Zoom Marketplace
- Salesforce Setup

---

### Database Keys

**Frequency:** Every 180 days or if compromised

**Procedure:**
1. Generate new service role key in Supabase
2. Update `SUPABASE_SERVICE_ROLE_KEY` in Vercel
3. Deploy new version
4. Verify database connections work
5. Revoke old key after 7 days

**Note:** Service role key has full database access. Rotate carefully.

---

### Stripe Keys

**Frequency:** Every 90 days or if compromised

**Procedure:**
1. Generate new secret key in Stripe Dashboard
2. Update `STRIPE_SECRET_KEY` in Vercel
3. Update webhook secret if needed
4. Deploy new version
5. Verify payments work
6. Revoke old key after 7 days

**Note:** Keep old key active during transition to avoid payment failures.

---

### API Keys (OpenAI, etc.)

**Frequency:** Every 180 days or if compromised

**Procedure:**
1. Generate new API key in provider dashboard
2. Update environment variable in Vercel
3. Deploy new version
4. Verify API calls work
5. Revoke old key after 7 days

---

## Environment Variable Rules

### Never Commit Secrets

**❌ Don't:**
- Commit `.env` files to git
- Commit `.env.local` files
- Hardcode secrets in code
- Log secrets in console

**✅ Do:**
- Use `.env.example` for documentation
- Store secrets in Vercel environment variables
- Use `server-only` imports for server-side code
- Mask secrets in logs

---

### Access Control

**Who Can Access:**
- **Engineering Lead:** Full access
- **CTO:** Full access
- **DevOps:** Read-only access
- **Other Engineers:** No access (use service accounts)

**Vercel Access:**
- Use Vercel Teams for access control
- Require 2FA for all team members
- Audit access logs regularly

---

### Secret Storage

**Production:**
- Vercel Environment Variables (encrypted at rest)
- Supabase Vault (for user secrets)
- Never store in database unencrypted

**Development:**
- `.env.local` (gitignored)
- Never share `.env.local` files
- Use `.env.example` for documentation

---

## Data Security

### User Data

**Encryption:**
- OAuth tokens encrypted in `oauth_connections` table
- API keys encrypted in `secrets_vault` table
- PII encrypted at rest

**Access:**
- Row Level Security (RLS) enabled
- Users can only access their own data
- Service role key only for server-side operations

---

### Payment Data

**PCI Compliance:**
- Never store credit card numbers
- Use Stripe for all payment processing
- Stripe handles PCI compliance
- Only store Stripe customer IDs

**Webhook Security:**
- Verify webhook signatures
- Use `STRIPE_WEBHOOK_SECRET` for verification
- Reject unsigned webhooks

---

## Authentication & Authorization

### User Authentication

**Method:** Supabase Auth
- Email/password
- OAuth (Google, etc.)
- Magic links

**Security:**
- Password hashing (bcrypt)
- Session tokens (JWT)
- Refresh tokens
- 2FA support (if enabled)

---

### API Authentication

**Methods:**
- Session-based (cookies)
- API keys (for developers)
- OAuth tokens (for connectors)

**Authorization:**
- Check user ownership
- Verify API key validity
- Validate OAuth tokens

---

## Network Security

### HTTPS Only

**Enforcement:**
- Vercel forces HTTPS
- HSTS headers enabled
- Redirect HTTP to HTTPS

---

### CORS

**Configuration:**
- Allow only `NEXT_PUBLIC_APP_URL`
- No wildcard origins
- Credentials: same-origin only

---

### Rate Limiting

**Endpoints:**
- `/api/conversation/stream` - 10 requests/minute
- `/api/goals` - 100 requests/minute
- `/api/auth/*` - 5 requests/minute
- OAuth callbacks - 10 requests/minute

**Implementation:**
- Vercel Edge Functions rate limiting
- Database-level rate limiting (if needed)

---

## Incident Response

### Security Incidents

**If Secret Leaked:**
1. Rotate secret immediately
2. Revoke old secret
3. Check access logs for unauthorized use
4. Notify affected users (if user data at risk)
5. Write post-mortem

**If Data Breach:**
1. Activate kill switch
2. Assess scope of breach
3. Notify affected users (within 72 hours)
4. Report to authorities (if required)
5. Write post-mortem

---

## Compliance

### GDPR

**User Rights:**
- Right to access data
- Right to delete data
- Right to export data
- Right to rectification

**Implementation:**
- Data export endpoint
- Data deletion endpoint
- Privacy policy
- Terms of service

---

### SOC 2 (Future)

**Requirements:**
- Access controls
- Encryption at rest
- Audit logs
- Incident response
- Vendor management

**Status:** Not yet certified, working toward compliance

---

## Security Checklist

### Pre-Deployment

- [ ] All secrets in environment variables
- [ ] No secrets in code
- [ ] `.env` files gitignored
- [ ] RLS policies enabled
- [ ] HTTPS enforced
- [ ] Rate limiting configured
- [ ] Error messages don't leak secrets

### Post-Deployment

- [ ] Health check passes
- [ ] OAuth flows work
- [ ] Payments process correctly
- [ ] No secrets in logs
- [ ] Monitoring alerts configured

---

## Security Contacts

**Security Issues:** security@executeos.com  
**Engineering Lead:** [Name] - [Email]  
**CTO:** [Name] - [Email]

---

## Updates

**Last Reviewed:** 2026-01-30  
**Next Review:** 2026-04-30  
**Review Frequency:** Quarterly

---

**For security concerns:** security@executeos.com
