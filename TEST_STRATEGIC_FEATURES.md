# Test Strategic Features: Trust & Safety

## Overview
This document provides step-by-step testing instructions for the strategic trust & safety features implemented in ExecuteOS.

## Prerequisites
- Development server running: `npm run dev`
- At least one user account logged in
- Gmail integration connected (for GET_CLIENTS goals)

---

## Test 1: Global Kill Switch

### Setup
1. Create 2-3 goals of different types (GET_CLIENTS, APPLY_JOBS, RUN_SOCIAL)
2. Start all goals so they're in "running" status
3. Navigate to homepage (`/`)

### Expected Behavior
- ✅ "Stop All (X)" button appears in homepage header (where X = number of running goals)
- ✅ Button is red/destructive styling
- ✅ Clicking button shows confirmation dialog
- ✅ Dialog explains what will happen
- ✅ Confirming stops all running goals
- ✅ All goals change to "paused" status
- ✅ Events are emitted: `execution_paused` with reason `user_emergency_stop`
- ✅ Page refreshes to show updated state

### Test Steps
1. Go to homepage
2. Verify "Stop All" button appears (if goals are running)
3. Click "Stop All"
4. Verify confirmation dialog appears
5. Click "Stop All Execution" in dialog
6. Verify all goals are paused
7. Check events in goal pages - should see "Execution stopped by global kill switch"

### Verification
```sql
-- Check that goals were paused
SELECT id, status, paused_at 
FROM goals 
WHERE status = 'paused' 
ORDER BY paused_at DESC 
LIMIT 5;

-- Check that events were emitted
SELECT kind, message, data_json 
FROM execution_events 
WHERE kind = 'execution_paused' 
AND data_json->>'reason' = 'user_emergency_stop'
ORDER BY ts DESC 
LIMIT 5;
```

---

## Test 2: Next Action Preview

### Setup
1. Create a GET_CLIENTS goal with leads
2. Start the goal
3. Navigate to goal execution page (`/goals/[id]`)

### Expected Behavior
- ✅ "Next Actions" card appears above Execution Queue
- ✅ Shows next 1-3 actions that will execute
- ✅ Each action shows:
  - Step number (#1, #2, #3)
  - Risk label (🟢 Auto, 🟡 Approval required, 🔴 Explicit confirmation)
  - Title/description
  - Execution mode ("Will execute automatically", "Requires approval", etc.)
  - Capability badge
- ✅ First action has "Cancel" button (if canCancel is true)
- ✅ Updates every 2 seconds
- ✅ If countdown exists, shows countdown badge

### Test Steps
1. Go to goal execution page
2. Verify "Next Actions" card appears
3. Verify it shows next 1-3 actions
4. Verify risk labels are displayed correctly
5. If first action has "Cancel" button, click it
6. Verify action is canceled (check events)
7. Wait 2 seconds, verify preview updates

### Verification
```sql
-- Check that next actions API returns data
-- This should be tested via API endpoint directly
GET /api/goals/[id]/next-actions

-- Should return:
{
  "actions": [
    {
      "stepId": "...",
      "title": "...",
      "description": "...",
      "capability": "...",
      "executionMode": "...",
      "riskLevel": "low|medium|high",
      "canCancel": true|false
    }
  ],
  "countdown": null|number
}
```

---

## Test 3: Execution Health Metrics

### Setup
1. Have at least 2-3 completed goals
2. Have at least 1 running goal
3. Navigate to any goal execution page

### Expected Behavior
- ✅ "Execution Health" card appears above Metrics
- ✅ Shows:
  - Success rate (%) with color-coded badge
  - Tasks completed (green card)
  - Tasks blocked (amber card)
  - Average completion time (blue card)
  - Active goals (gray card)
- ✅ Success rate color:
  - Green if >= 80%
  - Amber if >= 60%
  - Red if < 60%
- ✅ Updates every 30 seconds

### Test Steps
1. Go to goal execution page
2. Verify "Execution Health" card appears
3. Verify all metrics are displayed
4. Verify success rate badge color matches percentage
5. Verify metrics are accurate (compare with actual data)
6. Wait 30 seconds, verify metrics update

### Verification
```sql
-- Calculate expected success rate
SELECT 
  COUNT(*) FILTER (WHERE status = 'completed') as completed,
  COUNT(*) FILTER (WHERE status = 'failed') as failed,
  CASE 
    WHEN COUNT(*) FILTER (WHERE status IN ('completed', 'failed')) > 0
    THEN (COUNT(*) FILTER (WHERE status = 'completed')::float / 
          COUNT(*) FILTER (WHERE status IN ('completed', 'failed'))::float * 100)::int
    ELSE 100
  END as success_rate
FROM goals
WHERE user_id = '[YOUR_USER_ID]';

-- Check tasks completed/blocked
SELECT 
  COUNT(*) FILTER (WHERE kind = 'plan_step_completed') as tasks_completed,
  COUNT(*) FILTER (WHERE kind IN ('execution_paused', 'integration_required')) as tasks_blocked
FROM execution_events
WHERE goal_id IN (SELECT id FROM goals WHERE user_id = '[YOUR_USER_ID]');
```

---

## Test 4: Risk Labels in Execution Queue

### Setup
1. Create a goal with mixed risk levels
2. Start the goal
3. Navigate to goal execution page

### Expected Behavior
- ✅ Each step in Execution Queue shows risk label
- ✅ Risk labels:
  - 🟢 Auto (low risk)
  - 🟡 Approval required (medium risk)
  - 🔴 Explicit confirmation (high risk)
- ✅ Risk label appears next to step description
- ✅ Text label appears below: "🟢 Auto", "🟡 Approval required", or "🔴 Explicit confirmation"

### Test Steps
1. Go to goal execution page
2. Scroll to Execution Queue
3. Verify each step shows risk label (emoji)
4. Verify text label appears below emoji
5. Verify labels match step risk levels from plan

### Verification
```sql
-- Check plan steps have risk levels
SELECT 
  id,
  execution_plan->'steps' as steps
FROM execution_runs
WHERE goal_id = '[GOAL_ID]'
ORDER BY started_at DESC
LIMIT 1;

-- Each step should have:
-- {
--   "riskLevel": "low"|"medium"|"high",
--   ...
-- }
```

---

## Test 5: 5-Second First Execution Guarantee

### Setup
1. Create a new goal (any type)
2. Click "Start"
3. Immediately navigate to goal execution page

### Expected Behavior
- ✅ "Starting..." event appears within 1 second
- ✅ First visible action appears within 5 seconds
- ✅ Timeline shows events immediately
- ✅ No blank/loading state for more than 5 seconds
- ✅ User never wonders "is it doing anything?"

### Test Steps
1. Create a new goal
2. Click "Start"
3. Immediately navigate to goal page
4. Start timer
5. Verify "Starting..." event appears within 1 second
6. Verify first action appears within 5 seconds
7. Verify timeline is populated

### Verification
```sql
-- Check event timing
SELECT 
  kind,
  message,
  ts,
  ts - (SELECT ts FROM execution_events WHERE goal_id = e.goal_id AND kind = 'info' AND message = 'Starting...' LIMIT 1) as time_since_start
FROM execution_events e
WHERE goal_id = '[GOAL_ID]'
ORDER BY ts ASC
LIMIT 10;

-- First event should be "Starting..." within 1 second of goal creation
-- First action should appear within 5 seconds
```

---

## Test 6: Integration Test - Full Flow

### Setup
1. Fresh user account
2. Gmail connected

### Test Flow
1. **Create Goal**: GET_CLIENTS with leads
2. **Start Goal**: Click "Start"
3. **Verify Immediate Feedback**:
   - "Starting..." appears within 1 second
   - Next Action Preview shows first action within 5 seconds
   - Execution Queue shows plan
   - Execution Health shows metrics
4. **Verify Risk Labels**: Check Execution Queue for risk labels
5. **Verify Next Actions**: Check Next Action Preview for upcoming actions
6. **Test Global Kill Switch**: Go to homepage, click "Stop All"
7. **Verify Stop**: All goals paused, events emitted
8. **Resume Goal**: Resume one goal
9. **Verify Resume**: Goal continues from where it stopped

### Expected Results
- ✅ All features work together seamlessly
- ✅ No dead ends
- ✅ Every block has a CTA
- ✅ User always knows what's happening
- ✅ User can stop everything instantly

---

## Common Issues & Solutions

### Issue: Global Kill Switch not appearing
**Solution**: Check that goals are in "running" or "pending" status. Button only appears when `activeGoalsCount > 0`.

### Issue: Next Action Preview empty
**Solution**: Check that goal has a plan. Verify `/api/goals/[id]/next-actions` returns data. Check that goal status is "running" or "paused".

### Issue: Execution Health shows 0% success rate
**Solution**: This is expected if no goals have completed yet. Create and complete a goal to see metrics.

### Issue: Risk labels not showing
**Solution**: Verify that plan steps have `riskLevel` field. Check planner output.

### Issue: "Starting..." event not appearing within 1 second
**Solution**: Check `lib/executeos/engine.ts` line 271. Verify `executeGoalPipeline` is called immediately after goal creation.

---

## Automated Test Script

Run this script to verify all features:

```bash
# Test script (manual verification required)
npm run dev

# 1. Create goals
# 2. Start goals
# 3. Check homepage for global kill switch
# 4. Check goal pages for next action preview
# 5. Check execution health
# 6. Check risk labels
# 7. Verify 5-second guarantee
```

---

## Success Criteria

✅ Global kill switch works and stops all goals  
✅ Next action preview shows upcoming actions with risk labels  
✅ Execution health displays accurate metrics  
✅ Risk labels appear correctly in Execution Queue  
✅ First action appears within 5 seconds  
✅ No dead ends - every block has a CTA  
✅ All features work together seamlessly  

---

## Notes

- All features are production-ready
- Build passes
- TypeScript is clean
- No lint errors
- Mobile responsive (verify manually)
