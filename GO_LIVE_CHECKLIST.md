# Go-Live Checklist

## Pre-Deployment

### 1. Environment Variables
- [ ] Copy `.env.example` to `.env.local` (development) and `.env.production` (production)
- [ ] Set all required environment variables:
  - [ ] `NEXT_PUBLIC_SUPABASE_URL` - Supabase project URL
  - [ ] `NEXT_PUBLIC_SUPABASE_ANON_KEY` - Supabase anon key
  - [ ] `SUPABASE_SERVICE_ROLE_KEY` - Supabase service role key (server-side only)
  - [ ] `NEXT_PUBLIC_APP_URL` - Full production URL (e.g., https://your-domain.com)
  - [ ] `OPENAI_API_KEY` - OpenAI API key
  - [ ] `GOOGLE_CLIENT_ID` - Google OAuth client ID
  - [ ] `GOOGLE_CLIENT_SECRET` - Google OAuth client secret
  - [ ] `GOOGLE_REDIRECT_URI` - Google OAuth redirect URI (must match Google Console)
  - [ ] `SLACK_CLIENT_ID` - Slack OAuth client ID (if using Slack)
  - [ ] `SLACK_CLIENT_SECRET` - Slack OAuth client secret (if using Slack)
  - [ ] `SLACK_REDIRECT_URI` - Slack OAuth redirect URI (must match Slack app)
  - [ ] `STRIPE_SECRET_KEY` - Stripe secret key (test or live)
  - [ ] `STRIPE_WEBHOOK_SECRET` - Stripe webhook signing secret
  - [ ] `CRON_SECRET` - Secret for cron job authentication (optional but recommended)
  - [ ] `NODE_ENV=production`

### 2. Database Migrations
- [ ] Run all migrations in order:
  - [ ] `001_initial_schema.sql`
  - [ ] `002_reliability_and_observability.sql`
  - [ ] `003_action_model_updates.sql`
  - [ ] `004_autopilot_settings.sql` (if exists)
  - [ ] `005_confidence_scoring.sql`
  - [ ] `006_idempotency_and_locks.sql`
  - [ ] `007_beta_launch.sql` - Subscriptions and onboarding
  - [ ] `008_billing_hardening.sql` - Webhook idempotency and entitlements
- [ ] Verify all tables created: `agent_actions`, `execution_locks`, `orchestrator_runs`, `user_subscriptions`, `stripe_events`, etc.
- [ ] Verify unique indexes on `(user_id, dedupe_key)` in `agent_actions`
- [ ] Verify unique index on `event_id` in `stripe_events` (for idempotency)
- [ ] Verify RLS policies are enabled and correct
- [ ] Verify `resolve_user_entitlements` function exists
- [ ] Verify `use_invite_code` function exists (if using beta invite mode)

### 3. OAuth Configuration

#### Google OAuth
- [ ] Create Google Cloud Project
- [ ] Enable Gmail API and Calendar API
- [ ] Create OAuth 2.0 credentials
- [ ] Add authorized redirect URIs:
  - Development: `http://localhost:3000/api/auth/google/callback`
  - Production: `https://your-domain.com/api/auth/google/callback`
- [ ] Required OAuth scopes:
  - `https://www.googleapis.com/auth/gmail.send`
  - `https://www.googleapis.com/auth/gmail.readonly`
  - `https://www.googleapis.com/auth/calendar.events`
  - `https://www.googleapis.com/auth/calendar.readonly`
  - `https://www.googleapis.com/auth/userinfo.email`
  - `https://www.googleapis.com/auth/userinfo.profile`

#### Slack OAuth (Optional)
- [ ] Create Slack app at https://api.slack.com/apps
- [ ] Add OAuth redirect URLs:
  - Development: `http://localhost:3000/api/auth/slack/callback`
  - Production: `https://your-domain.com/api/auth/slack/callback`
- [ ] Required OAuth scopes:
  - `channels:read`
  - `chat:write`
  - `im:read`
  - `im:history`
  - `users:read`

### 4. Stripe Configuration
- [ ] Create Stripe account and get API keys
- [ ] Create Pro subscription product and price in Stripe Dashboard
- [ ] Copy Price ID (starts with `price_`) and update database:
  ```sql
  UPDATE subscription_plans 
  SET stripe_price_id = 'price_xxxxx' 
  WHERE id = 'pro';
  ```
- [ ] Configure Stripe webhook:
  - Endpoint: `https://your-domain.com/api/stripe/webhook`
  - Events to listen for:
    - `checkout.session.completed`
    - `customer.subscription.created`
    - `customer.subscription.updated`
    - `customer.subscription.deleted`
    - `invoice.paid`
    - `invoice.payment_failed`
  - Copy webhook signing secret to `STRIPE_WEBHOOK_SECRET`
- [ ] Test webhook locally using Stripe CLI:
  ```bash
  stripe listen --forward-to localhost:3000/api/stripe/webhook
  stripe trigger checkout.session.completed
  ```

### 5. Cron Jobs Setup
- [ ] Set up cron job for daily plan generation:
  - Schedule: Daily at 6 AM UTC
  - Endpoint: `POST https://your-domain.com/api/cron/daily-plan`
  - Headers: `Authorization: Bearer <cron-secret>` (if implemented)
- [ ] Set up cron job for orchestrator runs:
  - Schedule: Every 4 hours
  - Endpoint: `POST https://your-domain.com/api/orchestrator/run`
  - Headers: `Authorization: Bearer <cron-secret>` (if implemented)
- [ ] Set up cron job for subscription reconciliation:
  - Schedule: Daily at 2 AM UTC
  - Endpoint: `POST https://your-domain.com/api/cron/reconcile-subscriptions`
  - Headers: `Authorization: Bearer <cron-secret>` (if implemented)
- [ ] Use Vercel Cron (if on Vercel) or external service (cron-job.org, EasyCron)

### 6. Build & Deploy
- [ ] Run `npm run build` locally to verify build succeeds
- [ ] Run all tests: `npm run test && npm run test:e2e`
- [ ] Deploy to staging environment first
- [ ] Run smoke tests on staging
- [ ] Deploy to production

## Post-Deployment

### 7. Stripe Verification
- [ ] **Test Purchase Flow**:
  - [ ] Create test user account
  - [ ] Navigate to Settings → Subscription
  - [ ] Click "Upgrade to Pro"
  - [ ] Complete Stripe checkout with test card: `4242 4242 4242 4242`
  - [ ] Verify webhook received and processed
  - [ ] Verify user subscription updated to Pro in database
  - [ ] Verify user can run orchestrator unlimited times
  - [ ] Verify Pro limits shown in Settings (25 actions, 10 sends)
- [ ] **Test Cancel Flow**:
  - [ ] Go to Stripe Dashboard → Customers → Select test customer
  - [ ] Cancel subscription
  - [ ] Verify webhook received (`customer.subscription.deleted`)
  - [ ] Verify subscription status = 'canceled' but plan_id still 'pro'
  - [ ] Verify user retains Pro access until `current_period_end`
  - [ ] Wait for period_end to pass (or manually set in DB)
  - [ ] Verify reconciliation job downgrades to Free
- [ ] **Test Payment Failure**:
  - [ ] Use Stripe test card that fails: `4000 0000 0000 0002`
  - [ ] Trigger invoice payment
  - [ ] Verify webhook received (`invoice.payment_failed`)
  - [ ] Verify subscription status = 'past_due'
  - [ ] Verify Settings shows "Payment Issue" warning
  - [ ] Verify "Fix Payment" button works
- [ ] **Test Webhook Idempotency**:
  - [ ] Send same webhook event twice
  - [ ] Verify event stored in `stripe_events` table
  - [ ] Verify second delivery returns 200 without side effects
  - [ ] Verify `processed` flag is true
- [ ] **Test Reconciliation**:
  - [ ] Manually modify subscription in database (e.g., change status)
  - [ ] Run reconciliation cron job
  - [ ] Verify subscription synced with Stripe
  - [ ] Verify mismatches repaired

### 8. Verification
- [ ] Verify homepage loads: `https://your-domain.com`
- [ ] Test authentication flow: `/auth/login`
- [ ] Test OAuth connections:
  - [ ] Google OAuth connects successfully
  - [ ] Slack OAuth connects successfully (if enabled)
- [ ] Test orchestrator run: `POST /api/orchestrator/run`
- [ ] Verify actions appear in `/activity`
- [ ] Verify System Status shows in `/settings`
- [ ] Check logs for any errors

### 9. Monitoring Setup
- [ ] Set up error tracking (Sentry, LogRocket, etc.)
- [ ] Set up uptime monitoring (UptimeRobot, Pingdom, etc.)
- [ ] Configure alerts for:
  - [ ] API errors > 5% error rate
  - [ ] Orchestrator failures
  - [ ] OAuth token refresh failures
  - [ ] Database connection failures
- [ ] Monitor Supabase dashboard for:
  - [ ] Database performance
  - [ ] API usage
  - [ ] Storage usage

### 10. Security
- [ ] Verify environment variables are not exposed in client bundle
- [ ] Verify RLS policies are active
- [ ] Verify OAuth tokens are encrypted/stored securely
- [ ] Set up rate limiting (if not already configured)
- [ ] Verify CORS settings
- [ ] Set up WAF (Web Application Firewall) if available

## Common Issues & Recovery

See [MONITORING.md](./MONITORING.md) for detailed monitoring and recovery procedures.
