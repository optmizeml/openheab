# ExecuteOS Architecture Map

**Generated:** 2026-01-30  
**Purpose:** Complete repository structure and entry points for production-grade refactoring

---

## Core Entry Points

### 1. Conversation Handler
**File:** `lib/executeos/conversation-handler.ts`  
**Function:** `runConversationTurn(options: ConversationTurnOptions)`  
**Purpose:** Single source of truth for all conversation processing (demo + production)

**Flow:**
1. Route intent (router → mode/domain/actionability)
2. If clarification needed → return question + chips
3. If THINK → generate content, return immediately
4. If PREPARE → generate plan (simulated), return plan
5. If EXECUTE → generate execution plan (simulated if executionEnabled=false)

**Key Features:**
- Unified pipeline for demo and production (only difference: `executionEnabled` flag)
- Human Fallibility Guard (MANDATORY)
- Risk Intelligence
- Memory Correction
- Trust Checks
- Performance Metrics
- Caching & Deduplication

### 2. Router
**File:** `lib/executeos/router.ts`  
**Function:** `routeIntent(intentText: string, userId?: string, runId?: string): Promise<RouterOutput>`  
**Purpose:** Multi-dimensional intent routing

**Dimensions:**
- **MODE:** THINK | PREPARE | EXECUTE
- **DOMAIN:** sales | admin | recruiting | client_acquisition | content | personal | work | school | home | life | business | other
- **ACTIONABILITY:** pure_content | plan_only | requires_external_action

**Key Features:**
- Task filter (deterministic, runs before LLM)
- Router verification
- User constitution checks
- Caching
- Circuit breaker
- Confidence thresholds

### 3. Mode Handlers
**File:** `lib/executeos/mode-handlers.ts`  
**Functions:**
- `handleThink()` - Pure content generation (NO planning, NO execution)
- `handlePrepare()` - Planning/drafting only (NO execution)
- `handleExecute()` - Plans + executes steps

**Critical Rule:** Handlers MUST NOT leak into each other.

### 4. Execution Engine
**File:** `lib/executeos/engine.ts`  
**Function:** `executeGoalPipeline()`  
**Purpose:** Orchestrates execution of goals with steps, capabilities, connectors

**Key Features:**
- Step execution
- Capability resolution
- Connector invocation
- Event emission
- Proof generation

---

## API Routes

### Demo Routes
- `/api/demo/conversation` - Demo conversation handler (non-streaming)
- `/api/demo/conversation/stream` - Demo conversation handler (streaming)

### Production Routes
- `/api/goals/*` - Goals management (23 routes)
  - `/api/goals` - List/create goals
  - `/api/goals/[id]/run` - Execute goal
  - `/api/goals/[id]/stop` - Stop execution
  - `/api/goals/[id]/approve-step` - Approve step
  - `/api/goals/[id]/events` - Get events
  - `/api/goals/[id]/metrics` - Get metrics
  - etc.

### Authentication
- `/api/auth/google` - Google OAuth initiation
- `/api/auth/google/callback` - Google OAuth callback
- `/api/auth/slack` - Slack OAuth initiation
- `/api/auth/slack/callback` - Slack OAuth callback

### Execution
- `/api/execution/global-kill` - STOP ALL execution
- `/api/execution/health` - Execution health check

### Memory
- `/api/memory` - Get memory
- `/api/memory/correct` - Correct memory
- `/api/memory/forget` - Forget memory
- `/api/memory/review` - Review memory

### Connectors
- `/api/gmail/send` - Send email via Gmail
- `/api/gmail/sync` - Sync Gmail
- `/api/calendar/sync` - Sync calendar
- `/api/calendar/respond` - Respond to calendar invite
- `/api/slack/sync` - Sync Slack

### Billing
- `/api/stripe/create-checkout` - Create checkout session
- `/api/stripe/create-checkout-plan` - Create checkout with plan
- `/api/stripe/create-portal` - Create customer portal
- `/api/stripe/webhook` - Stripe webhook handler

### Dev/Admin
- `/api/dev/debug-bundle` - Export debug bundle
- `/api/dev/connectors` - List connectors
- `/api/dev/test-connector` - Test connector
- `/api/dev/perf/summary` - Performance summary
- `/api/system/status` - System status

### Cron Jobs
- `/api/cron/daily-plan` - Generate daily plan
- `/api/cron/poll-replies` - Poll email replies
- `/api/cron/rebalance` - Rebalance credits
- `/api/cron/reconcile-subscriptions` - Reconcile subscriptions
- `/api/cron/recurring-goals` - Process recurring goals
- `/api/cron/watchdog` - Watchdog monitoring

---

## Frontend Pages

### Public Pages
- `/` - Landing page
- `/demo` - Demo chat interface (no auth)
- `/landing` - Landing page (alternative)
- `/auth/login` - Login page
- `/auth/callback` - Auth callback

### App Pages (Auth Required)
- `/app` - Main app home (chat interface)
- `/goals` - Goals list
- `/goals/[id]` - Goal detail
- `/goals/[id]/share` - Share goal
- `/approvals` - Approvals inbox
- `/settings` - User settings
- `/account` - Account/billing
- `/activity` - Activity feed
- `/dashboard` - Dashboard
- `/projects` - Projects
- `/assignments` - Assignments

### Onboarding
- `/onboarding` - Onboarding flow
- `/onboarding/beta` - Beta onboarding
- `/onboarding/first-win` - First win screen
- `/setup` - Setup page

### Goal Templates
- `/goal/get-clients/start` - Get clients goal starter
- `/goal/apply-jobs/start` - Apply to jobs goal starter
- `/goal/run-social/start` - Run social goal starter
- `/goal/custom/start` - Custom goal starter

### Dev/Admin Pages
- `/dev/connectors` - Connector management
- `/dev/incidents` - Incidents dashboard
- `/dev/operator-review` - Operator review
- `/dev/perf` - Performance dashboard
- `/dev/qa` - QA dashboard
- `/admin/invites` - Invite code management
- `/admin/status` - Admin status

### Other
- `/gallery` - Gallery of completed goals
- `/r/[id]` - Responsibility detail (redirects from goals)
- `/generated/[...path]` - Generated content viewer

---

## UI Components

### Core Chat Components
- `components/executeos/chat-interface.tsx` - Main chat interface
- `components/executeos/chat-message.tsx` - Chat message bubble
- `components/executeos/execution-drawer.tsx` - Execution drawer (approvals/blocked)
- `components/executeos/context-capsule.tsx` - Memory capsule display
- `components/executeos/proof-overlay.tsx` - Proof bundle viewer

### Execution Components
- `components/executeos/execution-queue.tsx` - Execution queue display
- `components/executeos/execution-timeline.tsx` - Event timeline
- `components/executeos/receipts-panel.tsx` - Proof receipts
- `components/executeos/execution-health.tsx` - Execution health metrics

### UI Components (Radix)
- `components/ui/button.tsx` - Button
- `components/ui/card.tsx` - Card
- `components/ui/dialog.tsx` - Dialog
- `components/ui/dropdown-menu.tsx` - Dropdown menu
- `components/ui/input.tsx` - Input
- `components/ui/textarea.tsx` - Textarea
- `components/ui/sheet.tsx` - Sheet (drawer)
- `components/ui/tabs.tsx` - Tabs
- `components/ui/badge.tsx` - Badge
- `components/ui/alert-dialog.tsx` - Alert dialog
- `components/ui/collapsible.tsx` - Collapsible
- `components/ui/label.tsx` - Label
- `components/ui/separator.tsx` - Separator
- `components/ui/skeleton.tsx` - Skeleton loader

### Specialized Components
- `components/executeos/account-modal.tsx` - Account settings modal
- `components/executeos/local-operator-status.tsx` - Local operator status
- `components/executeos/explainability-drawer.tsx` - Explainability drawer
- `components/executeos/confidence-dial.tsx` - Confidence dial
- `components/executeos/panic-confirm-modal.tsx` - Panic confirmation
- `components/executeos/undo-mitigation-ui.tsx` - Undo/mitigation UI
- `components/executeos/memory-correction-ui.tsx` - Memory correction UI
- `components/executeos/onboarding-flow.tsx` - Onboarding flow

---

## Library Structure

### ExecuteOS Core (`lib/executeos/`)

#### Routing & Classification
- `router.ts` - Main router (multi-dimensional intent routing)
- `router-verification.ts` - Router output verification
- `task-filter.ts` - Deterministic task filtering
- `universal-classifier.ts` - Universal task classification
- `universal-router.ts` - Universal router (legacy?)
- `intent-shape-classifier.ts` - Intent shape classification

#### Mode Handlers
- `mode-handlers.ts` - THINK/PREPARE/EXECUTE handlers
- `conversation-handler.ts` - Unified conversation handler

#### Execution
- `engine.ts` - Execution engine
- `planner.ts` - Plan generation
- `plan-verifier.ts` - Plan verification
- `plans.ts` - Plan utilities

#### Safety & Trust
- `always-on-trust.ts` - Trust checks (router, planner, executor, content)
- `human-fallibility-guard.ts` - Human fallibility detection
- `risk-intelligence.ts` - Risk assessment
- `execution-safety.ts` - Execution safety checks
- `email-safeguards.ts` - Email-specific safeguards
- `reputation-guard.ts` - Reputation protection

#### Connectors
- `lib/connectors/` - Connector framework
  - `base-connector.ts` - Base connector interface
  - `registry.ts` - Connector registry
  - `browser-connector.ts` - Browser operator connector
  - `oauth-connector.ts` - OAuth connector
  - `api-key-connector.ts` - API key connector
  - `native/` - Native connectors (GitHub, Microsoft 365, Shopify)
  - `proof-bundles.ts` - Proof bundle generation

#### Capabilities
- `capabilities.ts` - Capability definitions
- `capability-registry.ts` - Capability registry
- `capability-resolution.ts` - Capability resolution
- `capabilities/` - Individual capability implementations

#### Proof & Receipts
- `proof-engine.ts` - Proof generation
- `proof-compliance.ts` - Proof compliance checks
- `proof-enforcement.ts` - Proof enforcement
- `execution-receipts.ts` - Execution receipts

#### Memory & Context
- `memory-policy.ts` - Memory policy
- `memory-correction.ts` - Memory correction
- `memory-correction-integration.ts` - Memory correction integration
- `context-capsule.ts` - Context capsule (if exists)

#### User Model & Calibration
- `user-model.ts` - User model
- `user-calibration.ts` - User calibration
- `user-constitution.ts` - User constitution
- `user-constitution-prod.ts` - User constitution (production)

#### Performance & Reliability
- `performance-instrumentation.ts` - Performance tracking
- `performance-delight.ts` - Performance optimization
- `performance-monitoring.ts` - Performance monitoring
- `reliability.ts` - Reliability patterns
- `cache.ts` - Caching

#### Quality & Intelligence
- `response-quality-gate.ts` - Response quality checks
- `self-critique.ts` - Self-critique
- `self-check-loop.ts` - Self-check loop
- `perfection-gate.ts` - Perfection gate
- `competence-awareness.ts` - Competence awareness
- `taste-originality.ts` - Taste & originality
- `meta-reasoning.ts` - Meta-reasoning

#### Natural Language
- `natural-language.ts` - Natural language conversion
- `jargon-remover.ts` - Jargon removal
- `clarifier.ts` - Clarification generation

#### World Model & Social
- `world-model.ts` - World model
- `world-model-inference.ts` - World model inference
- `world-model-prod.ts` - World model (production)
- `social-intelligence.ts` - Social intelligence

#### Outcome & Ownership
- `outcome-contracts.ts` - Outcome contracts
- `outcome-ownership.ts` - Outcome ownership
- `outcome-ownership-engine.ts` - Outcome ownership engine
- `outcome-verification.ts` - Outcome verification
- `outcome-memory.ts` - Outcome memory

#### Follow-Through
- `follow-through.ts` - Follow-through scheduling
- `follow-up-sequencing.ts` - Follow-up sequencing
- `completion-guarantee.ts` - Completion guarantee

#### Personal OS
- `personal-os.ts` - Personal OS
- `personal-os/` - Personal OS modules

#### Voice & Identity
- `voice-dna.ts` - Voice DNA
- `persona-continuity.ts` - Persona continuity

#### Agents
- `lib/agents/` - Agent implementations
  - `orchestrator-agent.ts` - Orchestrator agent
  - `work-agent.ts` - Work agent
  - `scheduler-agent.ts` - Scheduler agent
  - `inbox-agent.ts` - Inbox agent
  - `identity-agent.ts` - Identity agent
  - `academic-agent.ts` - Academic agent
  - `base.ts` - Base agent

#### Multi-Agent
- `multi-agent-swarm.ts` - Multi-agent swarm orchestration

#### Operators
- `browser-operator.ts` - Browser operator
- `local-operator.ts` - Local operator
- `local-operator-prod.ts` - Local operator (production)
- `operators/` - Operator implementations

#### Research
- `research-runtime.ts` - Research runtime
- `research-runtime-prod.ts` - Research runtime (production)
- `research/` - Research modules

#### Sandbox
- `code-execution-sandbox.ts` - Code execution sandbox
- `sandbox/` - Sandbox modules

#### Marketplace
- `marketplace.ts` - Marketplace
- `marketplace/` - Marketplace modules

#### Packs
- `packs/` - Pack implementations

#### Types
- `types/` - Type definitions
  - `canonical.ts` - Canonical types
  - `adapters.ts` - Type adapters

#### Other
- `beta-mode.ts` - Beta mode
- `beta-strict.ts` - Beta strict mode
- `beta-telemetry.ts` - Beta telemetry
- `autonomy-modes.ts` - Autonomy modes
- `intelligence-modes.ts` - Intelligence modes
- `execution-policy.ts` - Execution policy
- `inference-policy.ts` - Inference policy
- `judgment.ts` - Judgment
- `difficulty-scorer.ts` - Difficulty scoring
- `cost-ledger.ts` - Cost ledger
- `model-router.ts` - Model routing
- `model-executor.ts` - Model execution
- `streaming-engine.ts` - Streaming engine
- `streaming-handler.ts` - Streaming handler
- `debug-bundle.ts` - Debug bundle generation
- `audit.ts` - Audit logging
- `watchdog.ts` - Watchdog
- `watchdogs.ts` - Watchdogs
- `chaos-mode.ts` - Chaos mode
- `chaos-hardening.ts` - Chaos hardening
- `recovery-escalation.ts` - Recovery escalation
- `error-learning.ts` - Error learning
- `feedback-loop.ts` - Feedback loop
- `correction-handler.ts` - Correction handler
- `correction-learning.ts` - Correction learning
- `problem-discovery.ts` - Problem discovery
- `negative-intelligence.ts` - Negative intelligence
- `distribution-engine.ts` - Distribution engine
- `deliverables.ts` - Deliverables
- `leads.ts` - Leads
- `lead-scoring.ts` - Lead scoring
- `lead-sourcing.ts` - Lead sourcing
- `golden-first-task.ts` - Golden first task
- `action-map.ts` - Action map
- `action-preview.ts` - Action preview
- `action-reversal-engine.ts` - Action reversal
- `advanced-error-recovery.ts` - Advanced error recovery
- `audio-intelligence.ts` - Audio intelligence
- `video-understanding.ts` - Video understanding
- `multimodal-engine.ts` - Multimodal engine
- `multimodal/` - Multimodal modules
- `media/` - Media modules
- `business-intelligence.ts` - Business intelligence
- `exploration-engine.ts` - Exploration engine
- `deep-think-mode.ts` - Deep think mode
- `open-exploration-mode.ts` - Open exploration mode
- `creative-fluency-mode.ts` - Creative fluency mode
- `ultra-long-context.ts` - Ultra-long context
- `diagram-reasoning.ts` - Diagram reasoning
- `repository-reasoning.ts` - Repository reasoning
- `diff-analysis.ts` - Diff analysis
- `doc-to-actions.ts` - Document to actions
- `strategy-selection.ts` - Strategy selection
- `execution-memory.ts` - Execution memory
- `explainability-engine.ts` - Explainability engine
- `responsibility-model.ts` - Responsibility model
- `team-os.ts` - Team OS
- `team/` - Team modules
- `enterprise-teams-prod.ts` - Enterprise teams (production)
- `retention-loop-prod.ts` - Retention loop (production)
- `continuous-evaluation.ts` - Continuous evaluation
- `certification-suite-phase-k.ts` - Certification suite (phase K)
- `certification-suite-prod.ts` - Certification suite (production)
- `routing-trace.ts` - Routing trace
- `router-feedback.ts` - Router feedback
- `self-improvement.ts` - Self-improvement
- `failure-budget.ts` - Failure budget
- `production-observability.ts` - Production observability
- `migration-verification.ts` - Migration verification
- `unified-handler.ts` - Unified handler (DEPRECATED - redirects to conversation-handler)

### Infrastructure (`lib/`)

#### Database
- `lib/supabase/client.ts` - Supabase client (client-side)
- `lib/supabase/server.ts` - Supabase client (server-side)
- `lib/supabase/service.ts` - Supabase service

#### AI Clients
- `lib/openai.ts` - OpenAI client
- `lib/google-ai.ts` - Google AI client
- `lib/local-ai.ts` - Local AI client
- `lib/anthropic.ts` - Anthropic client

#### Connectors
- `lib/connectors/` - Connector framework (see above)

#### Executors
- `lib/executors/artifact-storage.ts` - Artifact storage
- `lib/executors/code-scaffold-executor.ts` - Code scaffold executor
- `lib/executors/document-generator.ts` - Document generator
- `lib/executors/human-delegation-executor.ts` - Human delegation executor

#### Infrastructure Services
- `lib/infrastructure/audio-transcriber.ts` - Audio transcription
- `lib/infrastructure/code-sandbox.ts` - Code sandbox
- `lib/infrastructure/video-processor.ts` - Video processing

#### Google Integration
- `lib/google/oauth.ts` - Google OAuth

#### Stripe
- `lib/stripe/client.ts` - Stripe client

#### Utilities
- `lib/utils/` - Utility functions

#### Validation
- `lib/validation/` - Validation schemas

#### API Utilities
- `lib/api-utils/auth.ts` - Auth utilities
- `lib/api-utils/errors.ts` - Error handling
- `lib/api-utils/ownership.ts` - Ownership checks
- `lib/api-utils/rate-limit.ts` - Rate limiting
- `lib/api-utils/validation.ts` - Validation

#### Observability
- `lib/observability/logger.ts` - Logger
- `lib/observability/metrics.ts` - Metrics

#### Permissions
- `lib/permissions/check.ts` - Permission checks

#### Reliability
- `lib/reliability/idempotency.ts` - Idempotency
- `lib/reliability/rate-limit.ts` - Rate limiting
- `lib/reliability/sync-lock.ts` - Sync locks

#### Policy
- `lib/policy/confidence.ts` - Confidence policy
- `lib/policy/engine.ts` - Policy engine

#### Playbooks
- `lib/playbooks/engine.ts` - Playbook engine

#### Orchestrator
- `lib/orchestrator/runner.ts` - Orchestrator runner

#### Other
- `lib/logger.ts` - Logger (legacy?)
- `lib/api-error.ts` - API error
- `lib/env.ts` - Environment variables
- `lib/env-validator.ts` - Environment validation

---

## Database Migrations

**Location:** `supabase/migrations/`  
**Total:** 81 migrations

### Key Migration Categories

1. **Core Schema** (001-010)
   - `001_initial_schema.sql` - Initial schema
   - `002_reliability_and_observability.sql` - Reliability & observability
   - `003_action_model_updates.sql` - Action model updates
   - `004_onboarding_checklist.sql` - Onboarding checklist
   - `005_confidence_scoring.sql` - Confidence scoring
   - `006_idempotency_and_locks.sql` - Idempotency & locks
   - `007_beta_launch.sql` - Beta launch
   - `008_billing_hardening.sql` - Billing hardening
   - `009_universal_execution_os.sql` - Universal execution OS
   - `010_executeos_core.sql` - ExecuteOS core

2. **Execution & Goals** (011-020)
   - `011_get_clients_gmail.sql` - Get clients Gmail
   - `012_add_warning_event_kind.sql` - Warning event kind
   - `013_universal_execution.sql` - Universal execution
   - `014_deliverables.sql` - Deliverables
   - `015_user_plans.sql` - User plans
   - `016_leads.sql` - Leads
   - `017_recurring_goals.sql` - Recurring goals
   - `018_follow_ups.sql` - Follow-ups
   - `019_phase4_recurring_enhancements.sql` - Phase 4 recurring enhancements
   - `020_phase6_public_sharing.sql` - Phase 6 public sharing

3. **Advanced Features** (021-040)
   - Personal OS, Voice DNA, Team OS, Marketplace, etc.

4. **Production Hardening** (041-075)
   - Cost ledger, distribution engine, proof enforcement, connector framework, etc.

---

## Test Structure

**Location:** `tests/`

### Test Categories

1. **Trust Tests** (`tests/trust/`)
   - `smoke.test.ts` - Smoke tests
   - `task-filter.test.ts` - Task filter tests
   - `think-mode.test.ts` - THINK mode tests
   - `execute-mode.test.ts` - EXECUTE mode tests
   - `prepare-mode.test.ts` - PREPARE mode tests
   - `email-guarantee.test.ts` - Email guarantee tests
   - `demo-parity.test.ts` - Demo parity tests
   - `failure-modes.test.ts` - Failure mode tests

2. **Always-On Trust** (`tests/always-on-trust.test.ts`)
   - Router trust checks
   - Content trust checks
   - Planner trust checks
   - Executor trust checks

3. **Contract Tests** (`tests/contracts/`)
   - `api-routes.test.ts` - API route contracts

4. **Boundary Tests** (`tests/boundaries/`)
   - `server-only-imports.test.ts` - Server-only import checks

5. **Other Tests**
   - `tests/research-agent.test.ts` - Research agent tests
   - Performance tests
   - Certification suite tests

---

## Key Design Patterns

### 1. Canonical Types
- **Location:** `lib/executeos/types/canonical.ts`
- **Purpose:** Single source of truth for types
- **Adapters:** `lib/executeos/types/adapters.ts` - Convert legacy types to canonical

### 2. Unified Pipeline
- **Entry Point:** `conversation-handler.ts::runConversationTurn()`
- **Used By:** Demo and production (only difference: `executionEnabled` flag)

### 3. Mode Separation
- **THINK:** Content only (no planning, no execution)
- **PREPARE:** Plan only (no execution)
- **EXECUTE:** Execution allowed

### 4. Safety Layers
- Human Fallibility Guard (MANDATORY)
- Risk Intelligence
- Router Verification
- Trust Checks
- Proof Generation

### 5. Connector Framework
- Registry-based connector system
- Browser operator fallback
- Proof bundle generation
- Capability resolution

---

## Next Steps for Production Readiness

1. **Phase 1:** Enforce canonical types everywhere
2. **Phase 2:** Chat-first frontend polish
3. **Phase 3:** Backend conversation pipeline correctness
4. **Phase 4:** Execution engine (durable, safe, real)
5. **Phase 5:** API hardening (security, validation, ownership)
6. **Phase 6:** Testing expansion
7. **Phase 7:** Viral onboarding + pricing
8. **Phase 8:** Deployment + runbooks + monitoring
