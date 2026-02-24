# Phase 4 Testing Guide: Recurring Responsibility (Retention Engine)

## Overview
Phase 4 adds recurring goal support, pause/resume functionality, outcome memory learning, and "Always keep this done" toggles.

## Prerequisites
- Phase 1, 2, and 3 completed
- Migrations run: `017_recurring_goals.sql`, `019_phase4_recurring_enhancements.sql`
- Gmail connected (for GET_CLIENTS testing)
- Test user with PRO or ELITE plan

## Test 1: Create Recurring Goal

### Steps
1. Go to `/goal/get-clients/start` (or any goal start form)
2. Fill in required fields
3. **Expected**: See "Schedule" section with:
   - Dropdown: Run once / daily / weekly / monthly / continuously
   - Checkbox: "Always keep this done (runs continuously)"
4. Select "Run daily"
5. Click "Start Goal"
   - **Expected**: 
     - Goal created with `recurrence: 'daily'`
     - Goal page shows: "Runs daily • Next run: [tomorrow's date]"
     - `next_run_at` is set to tomorrow

### Verify
- Recurrence selector appears in all start forms
- "Always keep this done" checkbox works
- When checked, recurrence is set to "forever"
- Goal is created with correct recurrence

## Test 2: "Always Keep This Done" Toggle

### Steps
1. Create a GET_CLIENTS goal
2. Check "Always keep this done" checkbox
   - **Expected**: 
     - Recurrence dropdown disabled
     - Recurrence automatically set to "forever"
3. Uncheck the checkbox
   - **Expected**: 
     - Recurrence dropdown enabled
     - Recurrence returns to previous selection
4. Start goal
   - **Expected**: Goal created with `recurrence: 'forever'`

### Verify
- Checkbox toggles recurrence correctly
- Dropdown is disabled when checkbox is checked
- Goal runs continuously after completion

## Test 3: Recurring Goal Execution

### Steps
1. Create a daily recurring GET_CLIENTS goal
2. Wait for goal to complete
3. Manually trigger recurring goals cron (or wait for scheduled run):
   ```bash
   curl -X GET "http://localhost:3000/api/cron/recurring-goals" \
     -H "Authorization: Bearer $CRON_SECRET"
   ```
   - **Expected**: 
     - Goal re-executes
     - New execution run created
     - `last_completed_at` updated
     - `next_run_at` set to next day

### Verify
- Recurring goals execute on schedule
- New runs are created for each execution
- `last_completed_at` is updated
- `next_run_at` is calculated correctly

## Test 4: Pause Recurring Goal

### Steps
1. Create a daily recurring goal
2. Wait for it to complete
3. On goal page, click "Pause Recurring" button
   - **Expected**: 
     - Button changes to "Resume Recurring"
     - Goal shows "(Paused)" indicator
     - Event appears: "Recurring goal paused"
     - `paused_at` field is set
4. Manually trigger recurring goals cron
   - **Expected**: 
     - Goal is NOT executed (skipped)
     - No new run created

### Verify
- Pause button appears for recurring goals
- Paused goals are skipped by scheduler
- `paused_at` field is set correctly

## Test 5: Resume Recurring Goal

### Steps
1. Create a paused recurring goal (or pause an existing one)
2. On goal page, click "Resume Recurring" button
   - **Expected**: 
     - Button changes to "Pause Recurring"
     - "(Paused)" indicator removed
     - Event appears: "Recurring goal resumed"
     - `paused_at` field is cleared
3. Manually trigger recurring goals cron
   - **Expected**: 
     - Goal executes normally
     - New run created

### Verify
- Resume button works correctly
- Paused goals resume execution
- `paused_at` is cleared

## Test 6: Outcome Memory - Learning from Success

### Steps
1. Create a GET_CLIENTS goal with Gmail connected
2. Send at least 2-3 emails successfully
3. Wait for replies (or simulate)
4. Create a new GET_CLIENTS goal
   - **Expected**: 
     - System uses successful subject lines from previous goal
     - Email drafts may reference successful patterns
     - Memory is applied during email drafting

### Verify
- Successful subject lines are stored
- Successful send times are stored
- Memory is applied to new goals
- Subject lines improve over time

## Test 7: Outcome Memory - Learning from Failures

### Steps
1. Create a GET_CLIENTS goal
2. Send an email that fails (simulate by disconnecting Gmail temporarily)
3. Create a new GET_CLIENTS goal
   - **Expected**: 
     - System avoids failed subject lines
     - Failed patterns are not repeated

### Verify
- Failures are recorded in memory
- Failed patterns are avoided in future goals
- Memory prevents repeating mistakes

## Test 8: Outcome Memory - Reply Tracking

### Steps
1. Create a GET_CLIENTS goal
2. Send emails successfully
3. Wait for replies (or manually trigger reply polling)
4. Check outcome memory
   - **Expected**: 
     - Response times are recorded
     - Average response time is calculated
     - Successful reply patterns are stored

### Verify
- Reply response times are tracked
- Average response time is calculated
- Memory improves future email timing

## Test 9: Recurring Goal UI on Goal Page

### Steps
1. Create a recurring goal (daily/weekly/monthly/forever)
2. Navigate to goal page
3. **Expected**: See:
   - Recurrence label: "Runs daily" (or weekly/monthly/continuously)
   - Next run time (if not forever)
   - Last completed time (if completed)
   - Pause/Resume button
4. If paused, see "(Paused)" indicator

### Verify
- Recurrence info is displayed correctly
- Next run time is shown
- Last completed time is shown
- Pause/Resume button works

## Test 10: Forever Mode (Continuous Execution)

### Steps
1. Create a goal with "Always keep this done" checked
2. Start the goal
3. Wait for completion
   - **Expected**: 
     - Goal immediately re-executes (within 1 minute)
     - Runs continuously until paused
     - `next_run_at` is set to 1 minute after completion

### Verify
- Forever goals run continuously
- Next run is scheduled immediately
- Can be paused/resumed like other recurring goals

## Test 11: Multiple Recurring Goals

### Steps
1. Create 3 recurring goals:
   - Daily GET_CLIENTS
   - Weekly APPLY_JOBS
   - Monthly RUN_SOCIAL
2. Wait for all to complete
3. Trigger recurring goals cron
   - **Expected**: 
     - All eligible goals execute
     - Each creates a new run
     - Scheduler processes up to 50 goals per run

### Verify
- Multiple recurring goals work simultaneously
- Each maintains its own schedule
- Scheduler handles multiple goals correctly

## Test 12: Outcome Memory Integration

### Steps
1. Create GET_CLIENTS goal
2. Send 5 emails successfully
3. Check execution_memory table:
   ```sql
   SELECT * FROM execution_memory WHERE user_id = '<your_user_id>' AND goal_type = 'GET_CLIENTS';
   ```
   - **Expected**: 
     - `what_worked.subjectLines` contains successful subject lines
     - `what_worked.sendTimes` contains send times
     - `response_patterns.averageResponseTime` is calculated (if replies received)

### Verify
- Memory is written to database
- Successful patterns are stored
- Response patterns are tracked
- Memory persists across goal runs

## Success Criteria

✅ Recurrence selector appears in all start forms  
✅ "Always keep this done" toggle works  
✅ Recurring goals execute on schedule  
✅ Pause/Resume functionality works  
✅ Scheduler skips paused goals  
✅ Outcome memory records successes  
✅ Outcome memory records failures  
✅ Outcome memory improves future executions  
✅ Recurring goal UI displays correctly  
✅ Forever mode runs continuously  

## Known Limitations

- Recurring goals cron must be set up externally (Vercel Cron, etc.)
- Outcome memory suggestions are basic (can be enhanced with LLM)
- Forever mode runs every 1 minute (can be adjusted)
- Maximum 50 goals processed per cron run

## Setup Instructions

1. **Run migrations**:
   ```sql
   -- In Supabase SQL Editor
   -- Run: supabase/migrations/017_recurring_goals.sql
   -- Run: supabase/migrations/019_phase4_recurring_enhancements.sql
   ```

2. **Set up recurring goals cron**:
   - Add to `vercel.json` or external cron service
   - Call: `GET /api/cron/recurring-goals` with `Authorization: Bearer $CRON_SECRET`
   - Frequency: Every minute (or as needed)

3. **Test recurring execution**:
   - Create a daily recurring goal
   - Wait for completion
   - Manually trigger cron or wait for scheduled run
   - Verify goal re-executes
