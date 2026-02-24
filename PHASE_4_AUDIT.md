# Phase 4 Audit: Recurring Responsibility (Retention Engine)

## Current State Analysis

### ✅ What EXISTS

1. **Recurring Goal Infrastructure**
   - ✅ Migration `017_recurring_goals.sql` adds:
     - `recurrence` field (once, daily, weekly, monthly, forever)
     - `next_run_at` field
     - `last_completed_at` field
     - Indexes for efficient querying
   - ✅ `executeGoal()` in engine.ts calculates `next_run_at`
   - ✅ Cron job `/api/cron/recurring-goals` processes recurring goals

2. **Execution Memory Table**
   - ✅ Migration creates `execution_memory` table
   - ✅ Stores: what_worked, what_failed, user_preferences, response_patterns
   - ✅ RLS policies in place

### ❌ What's MISSING

1. **Pause/Resume for Recurring Goals**
   - ❌ No UI to pause/resume recurring goals
   - ❌ No API endpoint to pause/resume
   - ❌ Scheduler should skip paused goals

2. **"Always Keep This Done" Toggles**
   - ❌ No UI toggle for "forever" mode
   - ❌ No automatic conversion to forever mode
   - ❌ No visual indicator of forever-running goals

3. **Outcome Memory Implementation**
   - ❌ No code to write to `execution_memory` table
   - ❌ No code to read from `execution_memory` to improve future executions
   - ❌ No learning from successful subject lines, send times, etc.

4. **Recurring Goal UI**
   - ❌ No UI to set recurrence when creating goals
   - ❌ No UI to see recurring schedule
   - ❌ No UI to manage recurring goals (pause/resume/edit schedule)

5. **Scheduler Enhancements**
   - ⚠️ Cron exists but may need:
     - Better error handling
     - Notification on failures
     - Rate limiting per user
     - Skip paused goals

## Phase 4 Requirements vs Current State

| Requirement | Status | Notes |
|------------|--------|-------|
| Recurring goal support (daily/weekly/monthly/forever) | ✅ Partial | DB schema exists, engine supports it, but no UI |
| Scheduler for recurring jobs | ✅ Partial | Cron exists but needs enhancements |
| Pause/resume for recurring goals | ❌ Missing | Need API + UI |
| "Always keep this done" toggles | ❌ Missing | Need UI + logic |
| Outcome memory (store what worked) | ❌ Missing | Table exists but no implementation |

## Implementation Plan

### 1. Outcome Memory System
- Create `lib/executeos/outcome-memory.ts`:
  - `recordSuccess()` - Store successful strategies
  - `recordFailure()` - Store failed attempts
  - `getMemory()` - Retrieve memory for similar goals
  - `applyMemory()` - Use memory in planning/execution

### 2. Pause/Resume for Recurring Goals
- Add `paused_at` field to goals table (or use status)
- Create API: `POST /api/goals/[id]/pause-recurring`
- Create API: `POST /api/goals/[id]/resume-recurring`
- Update scheduler to skip paused goals

### 3. "Always Keep This Done" Toggle
- Add UI toggle in goal creation/editing
- When enabled, set `recurrence: 'forever'`
- Visual indicator on goal page
- Auto-resume if paused

### 4. Recurring Goal UI
- Add recurrence selector in goal start forms
- Show recurring schedule on goal page
- Add pause/resume button for recurring goals
- Show next run time

### 5. Scheduler Enhancements
- Skip paused goals
- Better error handling and notifications
- Rate limiting per user
- Log execution history
