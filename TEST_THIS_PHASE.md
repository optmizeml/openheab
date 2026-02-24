# Phase 1 Testing Guide

## Prerequisites

1. Run migration: `supabase/migrations/017_phase1_plan_step_created.sql`
2. Ensure you have a user account (or create one)
3. For custom goals: Complete at least one fixed goal OR have a paid plan

## Test 1: "Never Idle" Rule (1 Second Guarantee)

**Goal**: Verify that "Starting..." event appears within 1 second of goal creation.

### Steps:
1. Navigate to `/goal/custom/start` (or any goal start page)
2. Fill in the form:
   - For custom: Enter "Run my business"
   - For GET_CLIENTS: Fill required fields
3. Click "Start Goal"
4. **Immediately** check the timeline on `/goals/[id]`

### Expected Result:
- Within 1 second, you should see:
  - "Starting..." event (kind: `info`)
  - "Received: [intent text]" event (kind: `intent_received`)
  - "Generating execution plan..." event (kind: `action`)

### Pass Criteria:
✅ "Starting..." appears within 1 second
✅ Intent received appears immediately after
✅ No blank timeline or loading state longer than 1 second

---

## Test 2: Plan Step Created Events

**Goal**: Verify that `plan_step_created` events are emitted for each step.

### Steps:
1. Create a custom goal: "Launch a Shopify store and get my first 10 sales"
2. Navigate to `/goals/[id]`
3. Check the timeline/events

### Expected Result:
- After `plan_generated` event, you should see:
  - Multiple `plan_step_created` events (one per step)
  - Each event should include:
    - `stepId`
    - `description`
    - `requiredCapabilities`
    - `executionMode`
    - `riskLevel` (low/medium/high)
    - `requiredIntegrations` (array)
    - `unblockAction` (if applicable)

### Pass Criteria:
✅ At least one `plan_step_created` event per step
✅ All step metadata is present in event data
✅ Steps appear in Execution Queue UI

---

## Test 3: Enhanced Execution Queue UI

**Goal**: Verify that Execution Queue shows plan steps with enhanced CTAs.

### Steps:
1. Create a GET_CLIENTS goal (without Gmail connected)
2. Navigate to `/goals/[id]`
3. Check the Execution Queue panel

### Expected Result:
- Execution Queue should show:
  - All plan steps with status indicators
  - Step 1 (Load or source leads): Should show "Upload CSV" button (if unblockAction is `upload_csv`)
  - Step 3 (Send emails): Should show "Connect Gmail" button (if blocked)
  - Status colors:
    - Green: Completed
    - Blue: Running
    - Yellow: Paused/Blocked
    - Gray: Simulated
    - White: Pending

### Pass Criteria:
✅ All steps visible in Execution Queue
✅ Blocked steps show appropriate CTA buttons
✅ Buttons are clickable and functional
✅ Status indicators are accurate

---

## Test 4: Plan Step Metadata (riskLevel, requiredIntegrations, unblockAction)

**Goal**: Verify that plan steps include Phase 1 enhancements.

### Steps:
1. Create a custom goal: "Apply to every finance internship in London"
2. Check the Execution Queue
3. Inspect the plan steps (via API or database)

### Expected Result:
- Each step should have:
  - `riskLevel`: 'low', 'medium', or 'high'
  - `requiredIntegrations`: Array of integration names (e.g., ['gmail'])
  - `unblockAction`: String indicating what's needed (e.g., 'connect_gmail', 'upload_csv', 'approve_step')

### Pass Criteria:
✅ All steps have `riskLevel` set
✅ Steps requiring integrations have `requiredIntegrations` populated
✅ Blocked steps have `unblockAction` set
✅ Metadata is visible in Execution Queue UI

---

## Test 5: Fixed Goals Still Work

**Goal**: Verify that existing fixed goals (GET_CLIENTS, APPLY_JOBS, RUN_SOCIAL) still work correctly.

### Steps:
1. Test GET_CLIENTS:
   - Go to `/goal/get-clients/start`
   - Fill form and start goal
   - Verify plan is generated with enhanced metadata
2. Test APPLY_JOBS:
   - Go to `/goal/apply-jobs/start`
   - Fill form and start goal
   - Verify plan includes risk levels
3. Test RUN_SOCIAL:
   - Go to `/goal/run-social/start`
   - Fill form and start goal
   - Verify plan is generated

### Expected Result:
- All fixed goals generate plans with:
  - Enhanced metadata (riskLevel, requiredIntegrations, unblockAction)
  - `plan_step_created` events
  - Proper Execution Queue display

### Pass Criteria:
✅ GET_CLIENTS works with enhanced metadata
✅ APPLY_JOBS works with enhanced metadata
✅ RUN_SOCIAL works with enhanced metadata
✅ No regressions in existing functionality

---

## Test 6: Custom Goal Planning

**Goal**: Verify that custom goals generate comprehensive plans with all Phase 1 enhancements.

### Steps:
1. Create a custom goal: "Manage my Instagram DMs forever"
2. Check the generated plan
3. Verify Execution Queue shows all steps

### Expected Result:
- Plan should include:
  - Multiple steps (5-15 steps)
  - Each step has:
    - Clear description
    - Required capabilities
    - Execution mode
    - Risk level
    - Required integrations (if any)
    - Unblock action (if blocked)

### Pass Criteria:
✅ Custom goal generates plan
✅ All steps have Phase 1 enhancements
✅ Plan is visible in Execution Queue
✅ Steps are actionable or clearly explain why blocked

---

## Quick Smoke Test (3 Minutes)

1. **Create Custom Goal** (1 min):
   - Go to `/goal/custom/start`
   - Enter: "Get me 10 clients this week"
   - Click "Start Goal"

2. **Verify Immediate Feedback** (30 sec):
   - Check timeline shows "Starting..." within 1 second
   - See `intent_received` event
   - See `plan_generated` event

3. **Check Execution Queue** (1 min):
   - Verify steps appear in Execution Queue
   - Check that steps have status indicators
   - Verify CTAs appear for blocked steps (if any)

4. **Verify Plan Step Events** (30 sec):
   - Check timeline for `plan_step_created` events
   - Verify each step has metadata

### Pass Criteria:
✅ All steps complete without errors
✅ Timeline shows immediate progress
✅ Execution Queue displays correctly
✅ No dead ends or blank states

---

## Known Issues / Edge Cases

- If Gmail is not connected, Step 3 of GET_CLIENTS should show "Connect Gmail" button
- If no leads are provided, Step 1 should show "Upload CSV" button
- Custom goals with very complex intents may take longer to plan (acceptable if < 10 seconds)

## Reporting Issues

If any test fails:
1. Note the exact step that failed
2. Check browser console for errors
3. Check server logs for errors
4. Verify migration was applied
5. Check that all environment variables are set
