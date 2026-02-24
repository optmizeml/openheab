# Deployment Guide

## Overview

This guide covers deploying ExecuteOS to production, including environment setup, migrations, health checks, and rollback procedures.

## Prerequisites

- Node.js 18+
- Supabase account and project
- Stripe account (for billing)
- OpenAI API key
- Google OAuth credentials (for Gmail/Calendar)
- Deployment platform (Vercel, Railway, etc.)

## Environment Variables

### Required Variables

```bash
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# OpenAI
OPENAI_API_KEY=sk-...

# Application
NEXT_PUBLIC_APP_URL=https://your-domain.com
NODE_ENV=production

# OAuth (Google)
GOOGLE_CLIENT_ID=your-client-id
GOOGLE_CLIENT_SECRET=your-client-secret
GOOGLE_REDIRECT_URI=https://your-domain.com/api/auth/google/callback

# OAuth (Slack - optional)
SLACK_CLIENT_ID=your-client-id
SLACK_CLIENT_SECRET=your-client-secret
SLACK_REDIRECT_URI=https://your-domain.com/api/auth/slack/callback

# Stripe
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PUBLISHABLE_KEY=pk_live_...

# Cron Jobs (optional but recommended)
CRON_SECRET=your-random-secret
```

### Validation

Before deployment, validate all environment variables:

```bash
# Check required variables are set
npm run typecheck  # Ensures no TypeScript errors
npm run build      # Ensures build succeeds
```

## Database Migrations

### Migration Order

Migrations must be applied in order. Key migrations:

1. `001_initial_schema.sql` - Core schema
2. `002_reliability_and_observability.sql` - Metrics, logs
3. `006_idempotency_and_locks.sql` - Idempotency, locks
4. `007_beta_launch.sql` - Subscriptions, onboarding
8. `008_billing_hardening.sql` - Billing, entitlements
10. `010_executeos_core.sql` - ExecuteOS core tables
15. `015_user_plans.sql` - User plans, caps
20. `020_phase6_public_sharing.sql` - Public sharing
24. `024_closed_beta.sql` - Beta features
30. `030_failure_budget.sql` - Failure budgets
41. `041_distribution_engine.sql` - Distribution, referrals
63. `063_production_hardening.sql` - Production metrics
68. `068_retention_loop_prod.sql` - Retention loop
72. `072_chaos_hardening.sql` - Chaos engineering
82. `082_api_idempotency.sql` - API idempotency

### Applying Migrations

**Option 1: Supabase Dashboard**
1. Go to Supabase Dashboard → SQL Editor
2. Run each migration file in order
3. Verify no errors

**Option 2: Supabase CLI**
```bash
supabase migration up
```

**Option 3: Verification Script**
```bash
npm run verify:migrations
```

### Post-Migration Verification

```sql
-- Verify key tables exist
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN (
  'goals', 'execution_runs', 'execution_events',
  'user_plans', 'user_subscriptions', 'outcome_receipts',
  'connector_incidents', 'circuit_breakers'
);

-- Verify RLS policies enabled
SELECT tablename, policyname FROM pg_policies 
WHERE schemaname = 'public' 
AND tablename IN ('goals', 'execution_runs', 'user_plans');
```

## Deployment Steps

### 1. Pre-Deployment Checks

```bash
# Run all quality gates
npm run build
npm run typecheck
npm run test:trust
npm run test:contracts
npm run test:boundaries
```

### 2. Environment Setup

1. Set all environment variables in deployment platform
2. Verify `NEXT_PUBLIC_APP_URL` matches your domain
3. Verify OAuth redirect URIs match your domain

### 3. Database Setup

1. Apply all migrations in order
2. Verify migrations: `npm run verify:migrations`
3. Check health endpoint: `curl https://your-domain.com/api/healthz`

### 4. Deploy Application

**Vercel:**
```bash
vercel --prod
```

**Railway:**
```bash
railway up
```

**Manual:**
```bash
npm run build
npm start
```

### 5. Post-Deployment Verification

1. **Health Check**: `curl https://your-domain.com/api/healthz`
   - Should return `{"status":"ok"}`

2. **Database Connection**: Check logs for connection errors

3. **API Endpoints**: Test key endpoints:
   - `/api/healthz` - Health check
   - `/api/goals/execute` - Goal execution (requires auth)
   - `/demo` - Demo page (no auth)

4. **Stripe Webhook**: Configure webhook endpoint:
   - URL: `https://your-domain.com/api/stripe/webhook`
   - Events: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`

5. **Cron Jobs**: Set up cron jobs (if using external cron):
   - `/api/cron/watchdog` - Watchdog monitoring
   - `/api/cron/poll-replies` - Email reply polling
   - `/api/cron/recurring-goals` - Recurring goals

## Rollback Plan

### Database Rollback

If migration fails:

1. **Identify failed migration**
2. **Restore from backup** (if available)
3. **Or manually revert**:
   ```sql
   -- Example: Revert migration 082
   DROP TABLE IF EXISTS idempotency_keys;
   ```

### Application Rollback

1. **Revert to previous deployment**:
   ```bash
   # Vercel
   vercel rollback
   
   # Railway
   railway rollback
   ```

2. **Verify rollback**:
   - Check health endpoint
   - Verify key features work
   - Check error logs

### Emergency Rollback

If critical issue:

1. **Stop new deployments**
2. **Revert to last known good version**
3. **Disable affected features** (if possible)
4. **Notify users** (if needed)

## Health Checks

### Health Check Endpoint

`GET /api/healthz`

**Response:**
```json
{
  "status": "ok",
  "timestamp": "2026-01-30T20:00:00Z",
  "checks": [
    {
      "name": "database",
      "status": "ok",
      "duration": 45
    },
    {
      "name": "supabase",
      "status": "ok",
      "duration": 23
    }
  ]
}
```

### Monitoring Health Checks

Set up external monitoring (e.g., UptimeRobot, Pingdom) to check:
- `GET /api/healthz` every 1 minute
- Alert if status != "ok" for 2+ consecutive checks

## Deployment Checklist

- [ ] All environment variables set
- [ ] All migrations applied
- [ ] Migrations verified
- [ ] Build passes (`npm run build`)
- [ ] Typecheck passes (`npm run typecheck`)
- [ ] Health check returns "ok"
- [ ] Stripe webhook configured
- [ ] OAuth redirect URIs match domain
- [ ] Cron jobs configured (if using external cron)
- [ ] Monitoring alerts configured
- [ ] Rollback plan documented

## Troubleshooting

### Build Fails

**Error**: TypeScript errors
**Fix**: Run `npm run typecheck` locally, fix errors

**Error**: Missing dependencies
**Fix**: Run `npm ci` to install exact versions

### Health Check Fails

**Error**: Database connection failed
**Fix**: Check `SUPABASE_SERVICE_ROLE_KEY` is correct

**Error**: Timeout
**Fix**: Check database is accessible, network connectivity

### Migration Fails

**Error**: Table already exists
**Fix**: Check if migration was partially applied, clean up manually

**Error**: Foreign key constraint
**Fix**: Check migration order, ensure dependencies exist

## Security Checklist

- [ ] `SUPABASE_SERVICE_ROLE_KEY` is secret (never exposed to client)
- [ ] `STRIPE_SECRET_KEY` is secret
- [ ] `OPENAI_API_KEY` is secret
- [ ] RLS policies enabled on all tables
- [ ] API routes require authentication (except `/healthz`, `/demo`)
- [ ] Rate limiting enabled
- [ ] CORS configured correctly
- [ ] Webhook secrets validated

## Next Steps

After deployment:
1. Monitor error logs
2. Check health check endpoint regularly
3. Review incident dashboard (`/dev/incidents`)
4. Monitor performance metrics
5. Set up alerts for critical issues
