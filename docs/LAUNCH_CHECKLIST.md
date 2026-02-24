# Launch Checklist

## Pre-Launch Verification

### Environment Variables
- [ ] `DATABASE_URL` - Supabase connection string
- [ ] `NEXT_PUBLIC_SUPABASE_URL` - Supabase project URL
- [ ] `NEXT_PUBLIC_SUPABASE_ANON_KEY` - Supabase anon key
- [ ] `SUPABASE_SERVICE_ROLE_KEY` - Service role key (server-only)
- [ ] `OPENAI_API_KEY` - OpenAI API key
- [ ] `STRIPE_SECRET_KEY` - Stripe secret key
- [ ] `STRIPE_WEBHOOK_SECRET` - Stripe webhook secret
- [ ] `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` - Stripe publishable key
- [ ] `SENTRY_DSN` - Sentry DSN (optional)
- [ ] `NEXT_PUBLIC_APP_URL` - Production app URL

### Database Migrations
- [ ] Run all migrations: `npm run migrate:run`
- [ ] Verify migrations applied: Check `supabase_migrations` table
- [ ] Verify RLS policies enabled
- [ ] Verify indexes created

### OAuth Configuration
- [ ] Google OAuth: Redirect URIs configured
- [ ] Microsoft OAuth: Redirect URIs configured
- [ ] Slack OAuth: Redirect URIs configured
- [ ] Test OAuth flows end-to-end

### Stripe Configuration
- [ ] Stripe webhook endpoint configured: `/api/stripe/webhook`
- [ ] Webhook events subscribed: `customer.subscription.*`, `invoice.*`
- [ ] Test webhook delivery
- [ ] Key rotation procedure documented

### Monitoring & Observability
- [ ] Sentry configured and tested
- [ ] Error tracking enabled
- [ ] Performance monitoring enabled
- [ ] Health check endpoint: `/api/healthz`

### Security
- [ ] RLS policies verified
- [ ] API routes authenticated
- [ ] Secrets not exposed in client bundles
- [ ] Rate limiting configured
- [ ] CORS configured correctly

## Deployment Steps

### 1. Build Verification
```bash
npm run build
npm run typecheck
npm run lint
```

### 2. Test Suite
```bash
npm test
npm run certify
```

### 3. Deploy to Vercel
```bash
npm run deploy:production
# OR
vercel --prod
```

### 4. Post-Deploy Verification
- [ ] Health check returns 200: `curl https://your-domain.com/api/healthz`
- [ ] OAuth redirects work
- [ ] Stripe webhooks receive events
- [ ] Database connections work
- [ ] API routes respond correctly

## Rollback Procedure

If deployment fails:
1. Revert to previous Vercel deployment
2. Check error logs in Vercel dashboard
3. Review Sentry for errors
4. Fix issues and redeploy

## Key Rotation

### Stripe Keys
1. Generate new keys in Stripe dashboard
2. Update environment variables in Vercel
3. Update webhook secret
4. Test payment flow
5. Document old keys for reference

### Database Credentials
1. Generate new service role key in Supabase
2. Update `SUPABASE_SERVICE_ROLE_KEY` in Vercel
3. Test database operations
4. Revoke old key after verification

## Incident Response

See `INCIDENT_PLAYBOOK.md` for detailed procedures.

## First 100 Users

See `FIRST_100_USERS_PLAYBOOK.md` for onboarding script and demo flows.
