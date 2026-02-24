# Universal Execution System - Setup Guide

## Step 1: Run the Migration

### Option A: Via Supabase Dashboard (Recommended)

1. **Open Supabase SQL Editor:**
   - Go to your Supabase Dashboard
   - Navigate to: SQL Editor → New Query
   - Or visit: `https://supabase.com/dashboard/project/[YOUR_PROJECT_ID]/sql/new`

2. **Copy and Run Migration:**
   - Open `supabase/migrations/013_universal_execution.sql`
   - Copy the entire contents
   - Paste into SQL Editor
   - Click "Run" or press `Cmd+Enter` (Mac) / `Ctrl+Enter` (Windows)

3. **Verify Success:**
   - You should see: "Success. No rows returned"
   - If you see errors about "already exists", that's okay - the migration uses `IF NOT EXISTS`

### Option B: Via Supabase CLI (If Installed)

```bash
# If you have Supabase CLI installed
supabase db push

# Or apply specific migration
supabase migration up
```

## Step 2: Verify Migration

Run this SQL in Supabase SQL Editor to verify:

```sql
-- Check that intent_text column exists
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'goals' 
AND column_name IN ('intent_text', 'constraints_json');

-- Check that CUSTOM_EXECUTION is allowed
SELECT constraint_name, check_clause
FROM information_schema.check_constraints
WHERE constraint_name = 'goals_type_check';

-- Check that new event kinds are allowed
SELECT constraint_name, check_clause
FROM information_schema.check_constraints
WHERE constraint_name = 'execution_events_kind_check';

-- Check execution_plan column exists
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'execution_runs' 
AND column_name = 'execution_plan';
```

**Expected Results:**
- ✅ `intent_text` column exists (type: text)
- ✅ `constraints_json` column exists (type: jsonb)
- ✅ `goals_type_check` includes 'CUSTOM_EXECUTION'
- ✅ `execution_events_kind_check` includes all new event kinds
- ✅ `execution_plan` column exists (type: jsonb)

## Step 3: Test Fixed Goals

1. **Start Dev Server** (if not running):
   ```bash
   npm run dev
   ```

2. **Test GET_CLIENTS:**
   - Go to: http://localhost:3000
   - Click "Get Me Clients"
   - Fill out the form:
     - Offer: "Test service"
     - Ideal Customer: "Small businesses"
     - Leads: `test@example.com`
   - Click "Start Goal"
   - **Expected**: Should redirect to `/goals/[id]` and show timeline with events

3. **Verify Timeline Shows:**
   - ✅ `intent_received` event (with generated intentText)
   - ✅ `plan_generated` event (with step count)
   - ✅ `plan_step_started` events
   - ✅ `plan_step_completed` or `plan_step_simulated` events
   - ✅ Legacy pipeline events (from backward compatibility)

## Step 4: Test Custom Goals

**Prerequisite**: You need to complete at least one goal OR have a paid plan.

1. **Complete a Fixed Goal First:**
   - Complete any of the three fixed goals (GET_CLIENTS, APPLY_JOBS, RUN_SOCIAL)
   - Or upgrade to Pro plan

2. **Access Custom Goals:**
   - Go to: http://localhost:3000
   - You should see "Do This For Me" button (gated)
   - Click it

3. **Create Custom Goal:**
   - Enter intent: "Launch a Shopify store and get my first 10 sales"
   - Set speed: Normal
   - Set risk tolerance: Medium
   - Click "Start Goal"

4. **Verify Custom Goal Execution:**
   - Should redirect to `/goals/[id]`
   - Timeline should show:
     - ✅ `intent_received` event (with your custom intent)
     - ✅ `plan_generated` event (LLM-generated plan)
     - ✅ `plan_step_started` events for each step
     - ✅ `plan_step_completed` or `plan_step_simulated` events
     - ✅ `integration_required` events (if integrations missing)
     - ✅ `execution_completed` event at the end

## Step 5: Monitor Execution

### Check Timeline Events

On the goal execution page (`/goals/[id]`), you should see:

**Planning Phase:**
- `intent_received` - Intent captured
- `plan_generated` - Plan created with step count

**Execution Phase:**
- `plan_step_started` - Step begins
- `plan_step_completed` - Step finished (real execution)
- `plan_step_simulated` - Step simulated (marked with badge)
- `integration_required` - Integration needed (shows CTA)
- `user_input_requested` - Waiting for user (pauses execution)

**Completion:**
- `execution_completed` - Goal finished

### Check Metrics

The "Outcomes" card should show:
- Metrics updated in real-time
- Counter values incrementing
- Clear labels for each metric

### Check Simulated vs Executed

- **Executed steps**: Green checkmark, no "(simulated)" badge
- **Simulated steps**: Amber info icon, "(simulated)" badge visible
- **Integration required**: Orange warning icon, "Connect [Integration]" CTA

## Troubleshooting

### Migration Errors

**Error: "column already exists"**
- ✅ This is fine - migration uses `IF NOT EXISTS`
- Continue to next step

**Error: "constraint does not exist"**
- ✅ This is fine - migration drops constraints first
- Continue to next step

**Error: "permission denied"**
- Check you're using the correct Supabase project
- Ensure you have admin access

### Custom Goal Not Showing

**"Do This For Me" button not visible:**
- ✅ Complete at least one fixed goal first
- ✅ Or upgrade to Pro plan
- ✅ Refresh the page after completing a goal

**Custom goal creation fails:**
- Check browser console for errors
- Verify migration ran successfully
- Check API route logs: `app/api/goals/execute/route.ts`

### Events Not Showing

**Timeline is empty:**
- Check that goal status is 'running'
- Verify polling is active (check network tab)
- Check browser console for errors

**Planning events missing:**
- Verify `intent_text` was saved to goal
- Check that planner is being called
- Look for errors in server logs

## Next Steps After Setup

1. **Test All Three Fixed Goals:**
   - GET_CLIENTS (with Gmail connected)
   - APPLY_JOBS
   - RUN_SOCIAL

2. **Test Custom Goals:**
   - Try different intents
   - Test with/without integrations
   - Verify simulation works when integrations missing

3. **Monitor Production:**
   - Watch for planning errors
   - Track execution success rates
   - Monitor integration connection rates

## Support

If you encounter issues:
1. Check `UNIVERSAL_EXECUTION.md` for architecture details
2. Review server logs for errors
3. Check browser console for client errors
4. Verify all migrations ran successfully
