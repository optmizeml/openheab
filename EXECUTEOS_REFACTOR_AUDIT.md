# ExecuteOS Refactor - Repo Audit & Implementation Plan

## Current State Assessment

### ✅ Already Implemented

1. **Database Schema** (`010_executeos_core.sql`)
   - ✅ `goals` table with all required fields
   - ✅ `execution_runs` table
   - ✅ `execution_events` table
   - ✅ `outcome_metrics` table
   - ✅ RLS policies in place
   - ✅ Helper function `update_outcome_metric`

2. **Core Engine** (`lib/executeos/engine.ts`)
   - ✅ `executeGoal()` function implemented
   - ✅ `emitEvent()` function
   - ✅ `updateMetric()` and `incrementMetric()` functions
   - ✅ Pipeline routing logic

3. **Goal Pipelines** (`lib/executeos/pipelines/`)
   - ✅ `get-clients.ts` - Basic structure exists
   - ✅ `apply-jobs.ts` - Basic structure exists
   - ✅ `run-social.ts` - Basic structure exists
   - ⚠️ Need enhancement: Better event emission, actual integrations

4. **UI Components** (`components/executeos/`)
   - ✅ `home-page.tsx` - Exists
   - ✅ `goal-execution-page.tsx` - Exists
   - ✅ `get-clients-start.tsx` - Exists
   - ✅ `apply-jobs-start.tsx` - Exists
   - ✅ `run-social-start.tsx` - Exists

5. **API Routes**
   - ✅ `/api/goals/execute` - Exists
   - ⚠️ Missing: `/api/goals/[id]/stop`
   - ⚠️ Missing: `/api/goals/[id]/events` (SSE or polling)

6. **Pages**
   - ✅ `/` - Root page exists (uses ExecuteOS)
   - ✅ `/goal/[type]/start` - Start pages exist
   - ✅ `/goals/[id]` - Goal execution page exists
   - ✅ `/goals` - Goals list page exists

### ❌ Needs Implementation

1. **Enhanced Pipelines**
   - Better event emission at each step
   - Integration with existing Gmail/Slack adapters
   - Proper error handling with event emission
   - Volume caps and rate limiting

2. **API Routes**
   - `/api/goals/[id]/stop` - Stop/pause goal
   - `/api/goals/[id]/events` - SSE endpoint for live events

3. **UI Enhancements**
   - Homepage: Clean 3-button hero
   - Start forms: Minimal questions, proper validation
   - Goal page: Live event feed (SSE or polling), metrics display, stop button

4. **Old UI Quarantine**
   - Redirect `/home` → `/`
   - Redirect `/dashboard` → `/`
   - Redirect `/activity` → `/goals` (or archive)
   - Redirect `/settings` → `/` (or archive)
   - Redirect `/projects` → `/` (or archive)
   - Keep `/admin/*` but simplify
   - Keep `/auth/*` for authentication

## Implementation Plan

### Phase 1: Enhance Core Engine & Pipelines
1. Add better event emission to pipelines
2. Add error handling with event emission
3. Integrate with existing adapters (Gmail, etc.)

### Phase 2: Create Missing API Routes
1. `/api/goals/[id]/stop` - Stop goal execution
2. `/api/goals/[id]/events` - SSE endpoint for live events

### Phase 3: Enhance UI
1. Homepage: Clean 3-button hero design
2. Start forms: Minimal, focused questions
3. Goal page: Live feed, metrics, stop button

### Phase 4: Quarantine Old UI
1. Create redirects for old routes
2. Archive old components (move to `archive/` folder)

### Phase 5: Testing & Verification
1. Test goal creation and execution
2. Test event emission
3. Test live feed
4. Verify build passes

## Files to Create/Modify

### New Files
- `app/api/goals/[id]/stop/route.ts`
- `app/api/goals/[id]/events/route.ts` (SSE)
- `app/archive/` (directory for old components)

### Modified Files
- `app/page.tsx` - Enhance homepage
- `components/executeos/home-page.tsx` - Clean 3-button design
- `components/executeos/goal-execution-page.tsx` - Add live feed, stop button
- `components/executeos/*-start.tsx` - Enhance forms
- `lib/executeos/pipelines/*.ts` - Better event emission
- `app/home/page.tsx` - Redirect to `/`
- `app/dashboard/page.tsx` - Redirect to `/`
- `app/activity/page.tsx` - Redirect to `/goals`
- `app/settings/page.tsx` - Redirect to `/`
- `app/projects/page.tsx` - Redirect to `/`

## Success Criteria

1. ✅ Homepage shows 3 clear buttons
2. ✅ Each button leads to minimal start form
3. ✅ Start form creates goal and redirects to execution page
4. ✅ Execution page shows live event feed
5. ✅ Execution page shows outcome metrics
6. ✅ Execution page has stop button
7. ✅ Old UI routes redirect appropriately
8. ✅ Build passes
9. ✅ TypeScript compiles without errors
