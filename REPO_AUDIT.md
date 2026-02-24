# ExecuteOS Refactoring - Repo Audit

## Current Architecture

### Tech Stack
- **Framework**: Next.js 14 (App Router)
- **Database**: Supabase (PostgreSQL)
- **Auth**: Supabase Auth
- **Payments**: Stripe (already integrated)
- **Language**: TypeScript

### Current Pages/Routes
1. `/` - Root (redirects)
2. `/auth/login` - Login page
3. `/home` - Main dashboard (TO BE REMOVED)
4. `/onboarding` - Onboarding flow (TO BE SIMPLIFIED)
5. `/settings` - Settings page (TO BE REMOVED)
6. `/activity` - Activity log (TO BE REPLACED)
7. `/projects` - Projects view (TO BE REPLACED)
8. `/admin/*` - Admin pages (KEEP but simplify)

### Current API Routes
- `/api/orchestrator/run` - Main orchestrator (REUSE logic)
- `/api/projects/create` - Project creation (REUSE)
- `/api/commands/execute` - Command execution (REUSE)
- `/api/gmail/*` - Gmail integration (REUSE as adapter)
- `/api/slack/*` - Slack integration (REUSE as adapter)
- `/api/calendar/*` - Calendar integration (REUSE as adapter)
- `/api/stripe/*` - Stripe (KEEP)
- `/api/auth/*` - Auth (KEEP)

### Current Agents (REUSE AS TOOL ADAPTERS)
- `orchestrator-agent.ts` - Main orchestrator
- `inbox-agent.ts` - Email handling
- `work-agent.ts` - Work tasks
- `scheduler-agent.ts` - Calendar
- `academic-agent.ts` - Academic tasks
- `identity-agent.ts` - Identity management

### Current Executors (REUSE)
- `code-scaffold-executor.ts` - Code generation
- `document-generator.ts` - Document generation
- `human-delegation-executor.ts` - Human delegation

### Current Database Schema
- `users` - User accounts
- `identity_profiles` - User profiles
- `projects` - Projects (REUSE, adjust)
- `deliverables` - Deliverables (REUSE, adjust)
- `agent_actions` - Agent actions (REUSE as ExecutionEvents)
- `orchestrator_runs` - Orchestrator runs (REUSE as ExecutionRuns)
- `subscriptions` - Stripe subscriptions (KEEP)
- `oauth_connections` - OAuth (KEEP)

## Proposed Architecture

### New Core Models
1. **Goal** - User's desired outcome
   - Types: GET_CLIENTS, APPLY_JOBS, RUN_SOCIAL
   - Status: pending, running, paused, completed, failed
   
2. **ExecutionRun** - Single execution attempt
   - Links to Goal
   - Status: running, completed, failed
   - Error tracking
   
3. **ExecutionEvent** - Timeline events
   - Links to ExecutionRun
   - Kind: action, result, error, metric
   - Message + data JSON
   
4. **OutcomeMetric** - Counter metrics
   - Links to Goal
   - Key-value pairs (e.g., "clients_contacted": 10)

### New API Structure
- `/api/goals/execute` - Single entry point (executeGoal)
- `/api/goals/[id]/stop` - Stop goal
- `/api/goals/[id]/events` - Get events (SSE or polling)

### New UI Structure
- `/` - Home with 3 buttons
- `/goal/get-clients/start` - Start GET_CLIENTS flow
- `/goal/apply-jobs/start` - Start APPLY_JOBS flow
- `/goal/run-social/start` - Start RUN_SOCIAL flow
- `/goals/[id]` - Goal execution page (timeline + metrics)

## Refactoring Plan

### Phase 1: Database Schema
- Create `goals` table (reuse projects structure)
- Create `execution_runs` table (reuse orchestrator_runs)
- Create `execution_events` table (reuse agent_actions structure)
- Create `outcome_metrics` table (new)

### Phase 2: Core Engine
- Create `executeGoal` function
- Create event emitter
- Create metrics updater
- Create job queue/worker

### Phase 3: Goal Pipelines
- GET_CLIENTS: Outreach + messaging
- APPLY_JOBS: Job search + application
- RUN_SOCIAL: Content generation + posting

### Phase 4: UI Refactor
- New home page (3 buttons)
- Goal start pages (minimal questions)
- Goal execution page (timeline + metrics)
- Remove old pages

### Phase 5: Cleanup
- Delete unused components
- Archive old pages
- Update README
