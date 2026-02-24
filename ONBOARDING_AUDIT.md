# Phase 0: Onboarding Audit Report

## Framework Stack
- **Framework**: Next.js 14.0.4 (App Router)
- **Database**: Supabase (PostgreSQL)
- **Auth**: Supabase Auth
- **Language**: TypeScript

## Onboarding Routes Identified

### Public Routes
- `/` - Homepage (requires auth, redirects to `/auth/login` if not)
- `/auth/login` - Login page
- `/auth/callback` - Auth callback (Supabase email verification)
- `/setup` - Setup page (public)

### Protected Routes (require auth)
- `/goal/get-clients/start` - GET_CLIENTS start form
- `/goal/apply-jobs/start` - APPLY_JOBS start form  
- `/goal/run-social/start` - RUN_SOCIAL start form
- `/goals/[id]` - Goal execution page (live feed)

### API Routes
- `/api/goals/execute` - **MISSING** (form calls this but route doesn't exist in `app/api/`)
- `/api/goals/[id]/events` - Get events (polling)
- `/api/goals/[id]/metrics` - Get metrics
- `/api/goals/[id]/stop` - Stop goal
- `/api/auth/google` - Initiate Google OAuth
- `/api/auth/google/callback` - Google OAuth callback
- `/api/auth/slack` - Initiate Slack OAuth
- `/api/auth/slack/callback` - Slack OAuth callback

### Quarantined Routes (redirect to `/`)
- `/home` → redirects to `/`
- `/dashboard` → redirects to `/`
- `/settings` → redirects to `/`
- `/activity` → redirects to `/goals`
- `/projects` → redirects to `/`

## Critical Bugs Found

### BUG #1: Missing API Route
**Route**: `/api/goals/execute`  
**Issue**: Form calls `POST /api/goals/execute` but route exists at `api/goals/execute/route.ts` (not `app/api/goals/execute/route.ts`)  
**Impact**: Goal creation will fail with 404  
**Root Cause**: Route in wrong directory (`api/` vs `app/api/`)  
**Severity**: CRITICAL - Blocks entire onboarding flow

### BUG #2: OAuth Callback Redirects to `/dashboard`
**Route**: `/api/auth/google/callback`  
**Issue**: Redirects to `${NEXT_PUBLIC_APP_URL}/dashboard?connected=google` but `/dashboard` redirects to `/`  
**Impact**: User sees redirect loop or lands on wrong page after OAuth  
**Root Cause**: Hardcoded redirect to quarantined route  
**Severity**: HIGH - Breaks OAuth flow

### BUG #3: No Error Handling in Goal Execution Page
**Route**: `/goals/[id]`  
**Issue**: If goal fetch fails, redirects to `/` silently  
**Impact**: User loses context, no error message  
**Root Cause**: Missing error handling and user feedback  
**Severity**: MEDIUM - Poor UX

### BUG #4: Polling Uses Wrong Query Param
**Component**: `GoalExecutionPage`  
**Issue**: Polls with `?since=${events[0]?.ts || ''}` but API expects `since` as timestamp, not event object  
**Impact**: Polling may not work correctly, may fetch all events every time  
**Root Cause**: Incorrect query parameter format  
**Severity**: MEDIUM - Performance issue

### BUG #5: Metrics Endpoint Doesn't Return Defaults
**Route**: `/api/goals/[id]/metrics`  
**Issue**: Returns empty array if no metrics, but UI expects at least default counters  
**Impact**: Empty metrics section on new goals  
**Root Cause**: No default metric initialization  
**Severity**: LOW - UX issue

### BUG #6: No Instant Event on Goal Start
**Engine**: `lib/executeos/engine.ts`  
**Issue**: First event is "Started X execution" but happens async, user may see blank timeline  
**Impact**: User sees empty timeline for first few seconds  
**Root Cause**: Event emission happens after async pipeline starts  
**Severity**: MEDIUM - UX issue

### BUG #7: Form Error Handling Uses Alert
**Component**: `GetClientsStartForm`  
**Issue**: Uses `alert()` for errors, not user-friendly  
**Impact**: Poor UX, blocks interaction  
**Root Cause**: No proper error UI component  
**Severity**: LOW - UX polish

### BUG #8: No Gmail Connection Check Before Goal Start
**Pipeline**: `lib/executeos/pipelines/get-clients.ts`  
**Issue**: Checks Gmail connection but error message not actionable  
**Impact**: User doesn't know how to connect Gmail  
**Root Cause**: Missing Connect CTA in error  
**Severity**: MEDIUM - Blocks GET_CLIENTS flow

### BUG #9: Missing Environment Variable Validation
**Multiple Routes**  
**Issue**: No validation that required env vars exist before using  
**Impact**: Silent failures or cryptic errors  
**Root Cause**: Missing env validation  
**Severity**: MEDIUM - Dev experience

### BUG #10: OAuth Callback Error Handling
**Route**: `/api/auth/google/callback`  
**Issue**: Errors redirect with message in URL, but `/dashboard` redirects, losing error  
**Impact**: User doesn't see OAuth errors  
**Root Cause**: Redirect chain loses error context  
**Severity**: HIGH - OAuth failures invisible

## Additional Issues

### Mobile Responsiveness
- Forms may not be fully responsive
- Buttons may be too small on mobile
- Timeline may overflow on small screens

### Performance
- Polling every 2 seconds may be too aggressive
- No debouncing on metrics refresh
- Events array grows unbounded (should limit)

### Error Recovery
- No retry mechanism for failed API calls
- No "Copy error details" button as requested
- Silent failures in many places

## Next Steps

1. **Fix BUG #1** - Move/create `/api/goals/execute` route in correct location
2. **Fix BUG #2** - Update OAuth callbacks to redirect to `/` or goal page
3. **Fix BUG #3** - Add error handling and user feedback
4. **Fix BUG #4** - Correct polling query parameter
5. **Fix BUG #5** - Return default metrics
6. **Fix BUG #6** - Emit instant event synchronously
7. **Fix BUG #7** - Replace alerts with proper error UI
8. **Fix BUG #8** - Add Connect Gmail CTA
9. **Fix BUG #9** - Add env validation
10. **Fix BUG #10** - Fix OAuth error handling

## Testing Checklist

- [ ] New user can access `/` without auth (or clear sign-in prompt)
- [ ] After login, redirects to `/` (homepage)
- [ ] Can click goal button and reach start form
- [ ] Form validation works
- [ ] Form submission creates goal
- [ ] Redirect to `/goals/[id]` works
- [ ] Goal page shows events immediately
- [ ] Polling works correctly
- [ ] Metrics display correctly
- [ ] Stop button works
- [ ] OAuth flow completes successfully
- [ ] OAuth errors are visible
- [ ] Mobile responsive
- [ ] No console errors
- [ ] Build passes
