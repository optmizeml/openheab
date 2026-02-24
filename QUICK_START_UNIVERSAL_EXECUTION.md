# Quick Start: Universal Execution System

## Step 1: Run Migration (Required)

### Copy This SQL to Supabase Dashboard:

1. **Open Supabase Dashboard:**
   - Go to: https://supabase.com/dashboard
   - Select your project
   - Navigate to: **SQL Editor** → **New Query**

2. **Copy the migration SQL:**
   - Open file: `supabase/migrations/013_universal_execution.sql`
   - Copy ALL contents (see below)
   - Paste into SQL Editor
   - Click **Run** (or press Cmd+Enter / Ctrl+Enter)

### Migration SQL:

```sql
-- Universal Execution System
-- Adds intentText, CUSTOM_EXECUTION type, and execution plan support

-- Add intentText to goals
ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS intent_text TEXT;

-- Add constraints JSONB for execution preferences
ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS constraints_json JSONB DEFAULT '{}';

-- Add execution plan storage
ALTER TABLE public.execution_runs
  ADD COLUMN IF NOT EXISTS execution_plan JSONB DEFAULT '[]';

-- Update goal type constraint to include CUSTOM_EXECUTION
ALTER TABLE public.goals
  DROP CONSTRAINT IF EXISTS goals_type_check;

ALTER TABLE public.goals
  ADD CONSTRAINT goals_type_check
  CHECK (type IN ('GET_CLIENTS', 'APPLY_JOBS', 'RUN_SOCIAL', 'CUSTOM_EXECUTION'));

-- Extend event kinds for universal execution
ALTER TABLE public.execution_events
  DROP CONSTRAINT IF EXISTS execution_events_kind_check;

ALTER TABLE public.execution_events
  ADD CONSTRAINT execution_events_kind_check
  CHECK (kind IN (
    'action', 'result', 'error', 'metric', 'info', 'warning',
    'intent_received', 'plan_generated', 'plan_step_started', 'plan_step_completed',
    'plan_step_simulated', 'integration_required', 'user_input_requested',
    'execution_paused', 'execution_resumed', 'execution_completed'
  ));

-- Add index for intent_text search
CREATE INDEX IF NOT EXISTS idx_goals_intent_text ON public.goals USING gin(to_tsvector('english', intent_text));

-- Add index for constraints_json
CREATE INDEX IF NOT EXISTS idx_goals_constraints ON public.goals USING gin(constraints_json);
```

3. **Verify Migration:**
   - After running, you should see: "Success. No rows returned"
   - If you see "already exists" errors, that's fine - migration uses `IF NOT EXISTS`

### Verify Migration Success:

Run this in SQL Editor to verify:

```sql
-- Quick verification
SELECT 
  CASE WHEN EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'goals' AND column_name = 'intent_text'
  ) THEN '✅ Migration successful!' 
  ELSE '❌ Migration failed - intent_text missing' 
  END AS status;
```

---

## Step 2: Test Fixed Goals

### Test GET_CLIENTS:

1. **Visit:** http://localhost:3000
2. **Sign in** (or create account if needed)
3. **Click:** "Get Me Clients" button
4. **Fill form:**
   - **Offer:** "Automated email marketing service"
   - **Ideal Customer:** "Small business owners with 5-50 employees"
   - **Leads:** 
     ```
     test1@example.com,John Doe,Acme Corp
     test2@example.com,Jane Smith,XYZ Inc
     ```
   - **Calendly Link:** (optional) `https://cal.com/yourname`
5. **Click:** "Start Goal"
6. **Expected:** Redirects to `/goals/[id]` with timeline

### What to Check in Timeline:

✅ **Within 5 seconds:**
- `intent_received` event (shows generated intentText)
- `plan_generated` event (shows step count)

✅ **Within 10 seconds:**
- `plan_step_started` events
- `plan_step_completed` events
- Legacy pipeline events (from backward compatibility)

✅ **Metrics Card:**
- Shows counters (leads_loaded, emails_sent, etc.)
- Updates in real-time

### Test Other Fixed Goals:

- **Apply Everywhere:** Similar flow, different form
- **Run My Social:** Similar flow, different form

---

## Step 3: Test Custom Goals

### Prerequisite:

You must complete at least ONE fixed goal first, OR have a paid plan.

### Steps:

1. **Complete a Fixed Goal:**
   - Complete any of the three fixed goals
   - Goal status should be "completed"

2. **Access Custom Goals:**
   - Go to: http://localhost:3000
   - You should now see **"Do This For Me"** button (gated feature)
   - If not visible, refresh the page

3. **Create Custom Goal:**
   - Click "Do This For Me"
   - Enter intent in textarea:
     ```
     Launch a Shopify store and get my first 10 sales
     ```
   - Set **Speed:** Normal
   - Set **Risk Tolerance:** Medium
   - Click "Start Goal"

4. **Watch LLM Planning:**
   - Timeline should show:
     - `intent_received` (your custom text)
     - `plan_generated` (LLM-generated plan with steps)
     - `plan_step_started` (each step begins)
     - `plan_step_completed` or `plan_step_simulated` (steps finish)
     - `integration_required` (if integrations missing)
     - `execution_completed` (goal finished)

### What to Look For:

✅ **Planning Phase:**
- Intent captured correctly
- Plan generated with multiple steps
- Steps have clear descriptions

✅ **Execution Phase:**
- Steps execute in order
- Simulated steps clearly marked with "(simulated)" badge
- Integration requirements show "Connect [Integration]" CTAs

✅ **Completion:**
- `execution_completed` event appears
- Metrics show final counts
- Timeline shows full execution history

---

## Troubleshooting

### Migration Issues:

**Error: "column already exists"**
- ✅ This is fine - migration uses `IF NOT EXISTS`
- Continue testing

**Error: "permission denied"**
- Check you're using correct Supabase project
- Ensure you have admin access

### Custom Goal Not Showing:

**"Do This For Me" button missing:**
- Complete a fixed goal first (status = "completed")
- Or upgrade to Pro plan
- Refresh homepage after completing goal

**Custom goal creation fails:**
- Check browser console for errors
- Check API route: `/api/goals/execute`
- Verify migration ran successfully

### Events Not Showing:

**Timeline is empty:**
- Check goal status is "running"
- Verify polling is active (check Network tab)
- Check browser console for errors

**Planning events missing:**
- Verify `intent_text` was saved (check database)
- Check server logs for planner errors
- Ensure OpenAI API key is set

---

## Expected Timeline Flow

### Fixed Goal (GET_CLIENTS):

```
1. intent_received → "Get paying clients via email outreach..."
2. plan_generated → "Generated plan with 5 steps"
3. plan_step_started → "Load and parse leads from input"
4. plan_step_completed → "Loaded 2 leads"
5. plan_step_started → "Draft personalized outreach emails"
6. plan_step_completed → "Drafted 2 emails"
7. plan_step_started → "Send emails via Gmail"
8. [integration_required] → "Connect Gmail to continue" (if not connected)
9. plan_step_completed → "Sent 2 emails" (if connected)
10. execution_completed → "Goal execution completed"
```

### Custom Goal:

```
1. intent_received → "Launch a Shopify store and get my first 10 sales"
2. plan_generated → "Generated plan with 7 steps"
3. plan_step_started → "Research Shopify setup requirements"
4. plan_step_simulated → "Simulated: research.search" (marked with badge)
5. plan_step_started → "Generate store name and branding"
6. plan_step_completed → "Generated: 'YourStoreName'"
7. ... (more steps)
8. execution_completed → "Goal execution completed"
```

---

## Success Criteria

✅ Migration runs without errors  
✅ Fixed goals work exactly as before  
✅ Timeline shows planning events  
✅ Custom goals accessible after first goal  
✅ LLM generates plans for custom goals  
✅ Simulated steps clearly marked  
✅ Integration requirements show CTAs  
✅ Build passes  
✅ No TypeScript errors  

---

## Next Steps After Testing

1. **Monitor Production:**
   - Watch for planning errors
   - Track execution success rates
   - Monitor integration connection rates

2. **Enhance Capabilities:**
   - Add more integrations
   - Improve simulation quality
   - Add more execution modes

3. **User Experience:**
   - Add user input collection UI
   - Improve plan refinement
   - Add recurring goal support
