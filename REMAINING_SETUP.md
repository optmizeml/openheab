# Remaining Setup Checklist

## ✅ Already Completed

- [x] Environment variables configured
- [x] `identity_profiles` table created
- [x] `users` table created
- [x] User trigger created (auto-creates public.users on signup)
- [x] Dev server running
- [x] Basic login/signup should work

## 🔄 Still Needed for Full Functionality

### 1. Essential Tables (Run These Migrations)

#### For Billing/Subscriptions (Required if using Stripe):
- [ ] **Migration 007**: `supabase/migrations/007_beta_launch.sql`
  - Creates `subscription_plans` table
  - Creates `user_subscriptions` table
  - Creates `orchestrator_run_tracking` table
  - Creates `beta_invite_codes` table (if using invite mode)
  - **Why**: Needed for billing features, plan limits, subscription management

#### For Billing Hardening (Required if using Stripe):
- [ ] **Migration 008**: `supabase/migrations/008_billing_hardening.sql`
  - Creates `stripe_events` table (webhook idempotency)
  - Creates `resolve_user_entitlements()` function
  - Creates `use_invite_code()` function
  - **Why**: Needed for webhook processing, entitlement resolution, invite codes

#### For Activity Logging:
- [ ] **Migration 002**: `supabase/migrations/002_reliability_and_observability.sql`
  - Creates `orchestrator_runs` table
  - Creates `metrics` table
  - Creates `execution_locks` table
  - Creates `logs` table
  - **Why**: Needed for activity tracking, metrics, preventing duplicate runs

#### For Onboarding Features:
- [ ] **Migration 004**: `supabase/migrations/004_onboarding_checklist.sql`
  - Adds onboarding fields to `identity_profiles`
  - **Why**: Needed for onboarding completion tracking

#### For Action Tracking:
- [ ] **Migration 003**: `supabase/migrations/003_action_model_updates.sql`
  - Updates `agent_actions` table structure
  - Adds fields to `identity_profiles`
  - **Why**: Needed for action history and tracking

#### For Confidence Scoring:
- [ ] **Migration 005**: `supabase/migrations/005_confidence_scoring.sql`
  - Creates `confidence_scores` table
  - **Why**: Needed for AI confidence tracking

#### For Idempotency:
- [ ] **Migration 006**: `supabase/migrations/006_idempotency_and_locks.sql`
  - Adds `dedupe_key` to `agent_actions`
  - Creates/updates `execution_locks` table
  - **Why**: Prevents duplicate actions, ensures idempotency

### 2. Quick Priority Assessment

**If you want to test basic signup/login:**
- ✅ Already done! Should work now.

**If you want billing/subscriptions to work:**
- ⚠️  Need migrations 007 and 008

**If you want activity logging:**
- ⚠️  Need migration 002

**If you want full onboarding flow:**
- ⚠️  Need migration 004

**If you want orchestrator runs to work:**
- ⚠️  Need migrations 002, 007

### 3. Recommended Migration Order

Run these in Supabase SQL Editor in this order:

1. ✅ `001_initial_schema.sql` - Already done (via QUICK_FIX.sql)
2. `002_reliability_and_observability.sql` - For activity tracking
3. `003_action_model_updates.sql` - For action history
4. `004_onboarding_checklist.sql` - For onboarding
5. `005_confidence_scoring.sql` - For AI confidence
6. `006_idempotency_and_locks.sql` - For duplicate prevention
7. `007_beta_launch.sql` - **IMPORTANT** for billing
8. `008_billing_hardening.sql` - **IMPORTANT** for billing

### 4. Quick Test

After running migrations, test:
- [ ] Sign up works
- [ ] Login works
- [ ] Onboarding page loads (if migration 004 run)
- [ ] Home page loads (if migrations 002, 007 run)
- [ ] Settings page loads (if migrations 007, 008 run)
- [ ] Billing features work (if migrations 007, 008 run)

### 5. How to Run Migrations

1. Go to: https://supabase.com/dashboard/project/qdzmseeidiynvotgzdmp/sql/new
2. Open each migration file from `supabase/migrations/`
3. Copy entire contents
4. Paste into SQL Editor
5. Click "Run"
6. Repeat for each migration in order

### 6. Current Status

**Working Now:**
- ✅ Basic authentication (signup/login)
- ✅ User creation
- ✅ Identity profiles creation

**Needs Migrations:**
- ⚠️  Billing/subscriptions (007, 008)
- ⚠️  Activity logging (002)
- ⚠️  Full onboarding (004)
- ⚠️  Orchestrator runs (002, 007)

---

**Recommendation**: Start by testing signup/login. If it works, you can add migrations as you need features. The app will work for basic auth without the other migrations.
