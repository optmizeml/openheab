# Run Database Migrations

Your Supabase database needs the tables created. Follow these steps:

## Quick Steps

1. **Go to Supabase SQL Editor:**
   - Visit: https://supabase.com/dashboard/project/qdzmseeidiynvotgzdmp/sql/new
   - Or: Dashboard → SQL Editor → New Query

2. **Run migrations in order:**
   Copy and paste each migration file content into the SQL Editor and run them one by one:

   - ✅ `001_initial_schema.sql` - Creates all base tables including `identity_profiles`
   - ✅ `002_reliability_and_observability.sql`
   - ✅ `003_action_model_updates.sql`
   - ✅ `004_onboarding_checklist.sql` (if exists)
   - ✅ `005_confidence_scoring.sql`
   - ✅ `006_idempotency_and_locks.sql`
   - ✅ `007_beta_launch.sql` - Subscriptions and billing
   - ✅ `008_billing_hardening.sql` - Webhook idempotency

3. **Verify:**
   After running migrations, check that tables exist:
   ```sql
   SELECT table_name 
   FROM information_schema.tables 
   WHERE table_schema = 'public' 
   ORDER BY table_name;
   ```

## Migration Files Location

All migration files are in: `supabase/migrations/`

## Important Notes

- Run migrations **in order** (001, 002, 003, etc.)
- Each migration should complete successfully before running the next
- If you see "already exists" errors, that's okay - migrations use `IF NOT EXISTS`
- The `identity_profiles` table is created in `001_initial_schema.sql`

## After Running Migrations

1. Restart your dev server
2. Try accessing the app again
3. The error should be gone!
