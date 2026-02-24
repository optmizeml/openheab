# ExecuteOS UI/UX Audit & Implementation Plan

## Current Route Structure

### Public Routes (Should be accessible)
- `/` - Currently redirects to login if not authenticated
- `/auth/login` - Login page ✅
- `/auth/callback` - OAuth callback ✅
- `/goals/[id]/share` - Public receipts (needs verification)
- `/gallery` - Public gallery (exists)

### App Routes (Auth required)
- `/app` - **NEW: Main app home** (doesn't exist yet)
- `/r/[id]` - **NEW: Responsibility detail** (doesn't exist yet, currently `/goals/[id]`)
- `/approvals` - **NEW: Approvals inbox** (doesn't exist yet)
- `/account` - **NEW: Account/billing** (doesn't exist yet, currently `/settings`)

### Old Routes (Need redirects)
- `/goals/[id]` - Should redirect to `/r/[id]`
- `/goals` - Should redirect to `/app`
- `/dashboard` - Should redirect to `/app`
- `/home` - Should redirect to `/app`
- `/settings` - Should redirect to `/account`
- `/projects` - Should redirect to `/app`
- `/activity` - Should redirect to `/app`
- `/assignments` - Should redirect to `/app`
- `/setup` - Should redirect to `/account` or keep for setup
- `/onboarding/*` - May keep or redirect

### Goal Start Routes (Keep but may need updates)
- `/goal/get-clients/start` - Keep
- `/goal/apply-jobs/start` - Keep
- `/goal/run-social/start` - Keep
- `/goal/custom/start` - Keep

## Current UI Components

### Homepage
- `components/executeos/home-page.tsx` - Current homepage
- Needs: Convert to `/app` structure

### Goal Execution
- `components/executeos/goal-execution-page.tsx` - Current goal page
- Needs: Convert to `/r/[id]` structure with new layout

### Forms
- `components/executeos/get-clients-start.tsx` - Keep
- `components/executeos/apply-jobs-start.tsx` - Keep
- `components/executeos/run-social-start.tsx` - Keep
- `components/executeos/custom-goal-start.tsx` - Keep

### Other Components
- `components/executeos/universal-task-input.tsx` - Keep, enhance
- `components/executeos/execution-queue.tsx` - Keep, enhance
- `components/executeos/global-kill-switch.tsx` - Keep, enhance
- `components/executeos/next-action-preview.tsx` - Keep
- `components/executeos/execution-health.tsx` - Keep

## Implementation Plan

### Phase 1: Route Structure
1. Create `/app` route
2. Create `/r/[id]` route (redirect from `/goals/[id]`)
3. Create `/approvals` route
4. Create `/account` route
5. Create `/demo` route
6. Update `/` to be landing page
7. Add redirects for old routes

### Phase 2: Global Layout
1. Create `AppLayout` component with:
   - Global top bar (logo, status, STOP ALL, avatar)
   - Sidebar (optional, mobile drawer)
2. Create `PublicLayout` component for landing/demo

### Phase 3: Core Pages
1. Landing page (`/`)
2. Demo mode (`/demo`)
3. App home (`/app`)
4. Responsibility detail (`/r/[id]`)
5. Approvals (`/approvals`)
6. Account (`/account`)

### Phase 4: Components
1. Universal input (enhanced)
2. Execution queue (enhanced)
3. Timeline (enhanced)
4. Receipts panel (enhanced)
5. Health panel (minimal)
6. Approvals UI
7. STOP ALL button

### Phase 5: Mobile & Accessibility
1. Mobile-first responsive
2. Keyboard navigation
3. ARIA labels
4. Focus states
