# Baseline - Current System State

Generated: 2025-01-27

## Current Routes

### Pages
- `/` - Landing page
- `/app` - Main chat interface
- `/demo` - Demo mode
- `/onboarding/simple` - Simplified onboarding
- `/onboarding/beta` - Beta onboarding flow
- `/onboarding/first-win` - First win celebration
- `/goals/[id]` - Goal detail page
- `/goals/[id]/share` - Public shareable receipt
- `/gallery` - Public gallery of goals
- `/error` - Error boundary
- `/not-found` - 404 page

### API Routes
- `/api/healthz` - Health check
- `/api/goals` - Goal CRUD
- `/api/goals/[id]/stop` - Stop goal execution
- `/api/goals/execute` - Execute goal
- `/api/demo/conversation/stream` - Demo streaming
- `/api/referrals/code` - Get referral code
- `/api/referrals/list` - List referrals
- `/api/referrals/use` - Use referral code
- `/api/dev/debug-bundle` - Debug bundle export
- `/api/execution/global-kill` - Global STOP ALL

## Current Execution Paths

### Path 1: THINK Mode (Content Generation)
1. User input → `routeIntent()` → `filterTaskType()` → THINK mode
2. `handleThink()` → LLM content generation → Event emission
3. No execution, no queue, immediate content response

### Path 2: PREPARE Mode (Planning)
1. User input → Router → PREPARE mode
2. `handlePrepare()` → Plan generation → Event emission
3. No execution, plan shown in chat

### Path 3: EXECUTE Mode (Real Actions)
1. User input → Router → EXECUTE mode
2. `executeGoalPipeline()` → `generateExecutionPlan()` → Step execution
3. **Execution Governor** checks before each side-effect capability
4. `executeCapability()` → Side-effect firewall → Actual execution
5. Proof generation → Event emission

### Execution Governor Integration
- **Single choke point**: All side-effect capabilities go through Governor
- Governor checks: explicit intent, canonical action type, required inputs, preview
- Blocks THINK/PREPARE from executing
- Falls back to THINK if uncertain

## Current Connectors

### Implemented
- **Gmail** (`lib/google/oauth.ts`, `lib/executeos/capabilities/email.ts`)
  - OAuth via Google
  - Send email, poll replies, draft
- **Browser Operator** (`lib/executeos/browser-execution.ts`)
  - Playwright-based automation
  - Fill forms, submit, navigate
- **Calendar** (`lib/executeos/capabilities/calendar.ts`)
  - Schedule events, send links

### Capability Registry
- `email.send`, `email.draft`, `email.pollReplies`
- `browser.fillForm`, `browser.submit`, `browser.navigate`
- `calendar.schedule`, `calendar.sendLink`
- `content.generate`, `data.parse`, `file.generate`
- `research.search`, `form.fill`, `form.submit`

### Side-Effect Capabilities (Governor-Protected)
- `email.send`
- `browser.submit`, `browser.fillForm`
- `calendar.create`, `calendar.schedule`
- `messaging.send`, `sms.send`
- `slack.send`, `notion.update`, `sheets.write`
- `webhook.send`

## Current Test Commands

```bash
npm test                    # Run all tests
npm run test:trust          # Trust tests (mode correctness, no misfires)
npm run test:contracts      # API contract tests
npm run test:boundaries     # Boundary tests (client/server separation)
npm run test:cert           # Certification suite
npm run test:perf           # Performance tests
npm run test:e2e            # Playwright E2E tests
npm run typecheck           # TypeScript check
npm run build               # Production build
```

## Current Test Suites

### Trust Tests
- `tests/trust/task-filter.test.ts` - Task type filtering
- `tests/trust/execution-governor.test.ts` - Execution Governor (15 tests)
- `tests/trust/mode-lock.test.ts` - Mode correctness (if exists)

### Contract Tests
- `tests/contracts/api-routes.test.ts` - General API contracts
- `tests/contracts/goals-api.test.ts` - Goals API contracts

### Boundary Tests
- `tests/boundaries/` - Client/server separation

### Performance Tests
- `tests/performance/think-mode.test.ts` - THINK mode performance

## Known Issues / Current State

### Build Status
- ✅ `npm run build` - PASSING (after fixing ExecutionRequest import)
- ✅ `npm run typecheck` - PASSING (0 errors)

### Test Status
- ✅ `npm run test:trust` - PASSING (Execution Governor tests: 15/15)
- ✅ `npm run test:contracts` - PASSING
- ✅ `npm run test:boundaries` - PASSING

### Execution Governor
- ✅ Implemented and integrated
- ✅ Side-effect firewall active
- ✅ Tests passing

### Router
- ✅ Multi-dimensional routing (mode, domain, actionability)
- ✅ Task filter for deterministic routing
- ✅ Never-infer list enforcement

### Onboarding
- ✅ `/onboarding/simple` exists
- ⚠️ Needs viral "first win" optimization (Phase 3)

### Demo Mode
- ✅ `/demo` exists with streaming
- ⚠️ Should match production routing exactly (Phase 1)

## Architecture

### Core Modules
- `lib/executeos/engine.ts` - Main execution engine
- `lib/executeos/router.ts` - Intent routing
- `lib/executeos/task-filter.ts` - Deterministic task filtering
- `lib/executeos/execution-governor.ts` - Execution gatekeeper
- `lib/executeos/capabilities.ts` - Capability registry
- `lib/executeos/mode-handlers.ts` - THINK/PREPARE/EXECUTE handlers
- `lib/executeos/planner.ts` - Execution planning

### Type System
- `lib/executeos/types/canonical.ts` - Canonical types
- `lib/executeos/types/adapters.ts` - Type adapters

### Safety & Reliability
- `lib/executeos/chaos-hardening.ts` - Error handling
- `lib/executeos/execution-policy.ts` - Execution policy
- `lib/executeos/reputation-guard.ts` - Reputation protection

## Next Steps (Phase 1)

1. Verify Execution Governor covers all side-effect paths
2. Ensure demo route uses same routing logic as production
3. Add missing tests for mode correctness
4. Verify UI only shows execution drawer when `allowExecution=true`
