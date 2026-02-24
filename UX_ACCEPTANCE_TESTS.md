# ExecuteOS UX Acceptance Tests

## Core UX Principles Verification

### 1. Calm over Clever
- [ ] No flashy animations or distracting elements
- [ ] Colors are muted (slate/gray/white palette)
- [ ] Typography is clear and readable
- [ ] Whitespace is generous
- [ ] No unnecessary motion

### 2. One Input → Execution Queue → Timeline → Receipts
- [ ] `/app` shows universal input prominently
- [ ] Creating a responsibility routes to `/r/[id]`
- [ ] `/r/[id]` shows: Queue → Timeline → Receipts → Health
- [ ] No other navigation paths required

### 3. No Dead Ends
- [ ] Every blocked state shows a CTA
- [ ] Every error shows a retry option
- [ ] Every pause shows a resume option
- [ ] No blank pages or infinite loading

### 4. User Control
- [ ] STOP ALL button visible at all times
- [ ] Pause/Resume works on each responsibility
- [ ] Approvals can be approved/denied
- [ ] Next actions can be cancelled

### 5. First Visible Progress <5 Seconds
- [ ] Creating a responsibility shows "Starting..." within 1 second
- [ ] First event appears within 5 seconds
- [ ] Execution queue populates immediately

### 6. Minimal Choices
- [ ] System decides execution mode (user doesn't choose)
- [ ] Constraints are optional and collapsed
- [ ] No agent selectors or workflow builders

## Route Structure Tests

### Public Routes
- [ ] `/` - Landing page (no auth required)
- [ ] `/demo` - Demo mode (no auth required)
- [ ] `/auth/login` - Login page
- [ ] `/auth/callback` - OAuth callback
- [ ] `/goals/[id]/share` - Public receipts (if public enabled)
- [ ] `/gallery` - Public gallery (if enabled)

### App Routes (Auth Required)
- [ ] `/app` - Main app home (redirects if not auth)
- [ ] `/r/[id]` - Responsibility detail (redirects if not auth)
- [ ] `/approvals` - Approvals inbox (redirects if not auth)
- [ ] `/account` - Account/billing (redirects if not auth)

### Redirects
- [ ] `/goals/[id]` → `/r/[id]`
- [ ] `/goals` → `/app`
- [ ] `/dashboard` → `/app`
- [ ] `/home` → `/app`
- [ ] `/settings` → `/account`

## Component Tests

### App Top Bar
- [ ] Logo visible on left
- [ ] Status dot + text in center (Green/Yellow/Red)
- [ ] STOP ALL button visible when goals active
- [ ] Account dropdown works

### Universal Input
- [ ] Large textarea with rotating placeholders
- [ ] "Hand this over" button
- [ ] Options collapsed by default
- [ ] Creates responsibility and routes to `/r/[id]`

### Responsibilities List
- [ ] Shows all user responsibilities
- [ ] Status badges (Running/Paused/Needs input/Completed)
- [ ] Last activity timestamp
- [ ] Next action preview
- [ ] Clicking opens `/r/[id]`

### Execution Queue
- [ ] Shows plan steps with status
- [ ] Risk labels (🟢🟡🔴)
- [ ] CTA buttons for blocked steps
- [ ] Updates live (polling/SSE)

### Timeline
- [ ] Chronological feed of events
- [ ] Human-readable messages (no stack traces)
- [ ] Timestamps relative ("2 minutes ago")
- [ ] Expandable details

### Receipts Panel
- [ ] Shows completed deliverables
- [ ] Copy button works
- [ ] Download button works
- [ ] Status badges

### Health Panel
- [ ] Success rate
- [ ] Tasks completed/blocked
- [ ] Average completion time
- [ ] No charts unless necessary

## Mobile Tests

- [ ] All buttons are tappable (min 44x44px)
- [ ] Forms are usable on mobile
- [ ] Timeline is readable
- [ ] Queue is scrollable
- [ ] Sidebar becomes drawer on mobile
- [ ] Top bar is responsive

## Accessibility Tests

- [ ] Keyboard navigation works
- [ ] ARIA labels present
- [ ] Focus states visible
- [ ] Screen reader friendly
- [ ] Color contrast meets WCAG AA

## Trust & Safety Tests

- [ ] STOP ALL pauses all goals immediately
- [ ] Next action preview shows countdown
- [ ] Cancel button works
- [ ] Risk labels display correctly
- [ ] Approval modals show clear previews
- [ ] Pause/Resume works deterministically

## Performance Tests

- [ ] Page loads in <2 seconds
- [ ] First event appears in <5 seconds
- [ ] Polling doesn't cause memory leaks
- [ ] No unnecessary re-renders
- [ ] Images optimized

## Error Handling Tests

- [ ] Network errors show retry option
- [ ] API errors show user-friendly message
- [ ] No silent failures
- [ ] Errors logged as events
- [ ] User can always continue or stop
