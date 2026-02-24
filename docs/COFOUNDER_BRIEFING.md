# ExecuteOS — Full Product & Technical Briefing for Co-Founder

This document explains **everything** the product does and how it works so a co-founder can fully understand scope, capabilities, and operations.

---

## Part 1: What ExecuteOS Is

### One-sentence definition

**ExecuteOS is the execution layer for humans: users declare what they want handled, and the system plans and runs real actions (email, calendar, leads, browser, voice, etc.) with policy controls, caps, and approval—not drafts or suggestions.**

### What it is NOT

- Not a chatbot that only answers questions.
- Not a workflow builder where users configure steps.
- Not an “AI assistant” that only produces text or drafts.

### What it IS

- An **execution platform**: it performs real actions in the world (send email, create calendar events, fill forms, make calls).
- **Intent-driven**: user states an outcome; the system figures out the steps and runs them.
- **Governed**: every execution goes through a policy engine (caps, risk, approval). Nothing runs without policy approval.
- **Auditable**: every capability run, policy decision, approval, and pause/resume is logged.

### The promise

**“Tell us what you want handled. We do it.”**

### Core loop

1. **Intent** — User says what they want (in chat or via a fixed goal flow).
2. **Plan** — System (LLM + planner) breaks it into ordered steps.
3. **Policy** — Check plan limits, daily caps, risk; require approval if needed.
4. **Execute** — Run steps via capabilities (Gmail, calendar, browser, etc.).
5. **Learn** — System remembers what worked (execution memory) and produces outcome receipts.

Everything is modeled as a **goal** with status: `pending` | `running` | `paused` | `completed` | `failed`. Each run is an **execution run** with an event timeline.

---

## Part 2: Goal Types (What Users Can Ask For)

There are four goal types. All go through the same execution engine.

### 1. Get Me Clients

**Purpose:** Find and reach out to potential clients to generate leads and meetings.

**What it does:**
- **Lead sourcing:** User can import leads via CSV or paste. On PRO/ELITE, system can discover leads from public sources (with dedup and validation). All sources are labeled; no LinkedIn scraping or login-required sources.
- **Email outreach:** Send personalized emails via Gmail, with follow-ups and optional Calendly links.
- **Reply handling:** A cron job (`/api/cron/poll-replies`) polls Gmail for replies so the system can react (e.g. “reply received”, “meeting booked”).
- **Deliverability:** Plan-based caps and safeguards to protect sender reputation.
- **Transparency:** User sees what was sent, to whom, and from which source.

**User flow:** User goes to `/goal/get-clients/start`, configures offer, channel, target customer, then starts. A goal is created and execution runs (email sending, follow-ups, etc.).

### 2. Apply Everywhere For Me

**Purpose:** Automate job applications (search and apply to jobs).

**What it does:**
- **Browser automation:** Uses Playwright to fill application forms, upload resumes, submit applications.
- **Approval gates:** High-risk or sensitive steps (e.g. submit application) can require user approval before execution.
- **Job search:** System can search for roles (user specifies roles, locations) and then apply according to user preferences.

**User flow:** User goes to `/goal/apply-jobs/start`, sets roles and locations, then starts. Goal runs; user may be prompted to approve steps.

### 3. Run My Social Media

**Purpose:** Generate and post content for the user’s brand on social platforms.

**What it does:**
- **Content generation:** LLM generates posts based on niche, platform, and tone.
- **Publishing:** Can post to connected platforms (e.g. Twitter if API configured; otherwise browser fallback).
- **Scheduling:** Can be combined with recurring goals (e.g. “run my social every day”).

**User flow:** User goes to `/goal/run-social/start`, sets niche, platform, tone, then starts.

### 4. Custom Execution

**Purpose:** Free-form “do this for me” in natural language.

**What it does:**
- User types anything in chat: “Follow up with my leads”, “Book my meetings”, “Send a summary to my team”.
- System classifies intent, builds a plan (steps), checks policy, then executes (email, calendar, Slack, browser, etc.).
- Uses the same pipeline as fixed goals: plan → policy → step loop → receipts.

**User flow:** User is in `/app` (main chat). They type a request. If the router decides EXECUTE mode, the system creates a goal and run and executes (possibly after approval in PREPARE mode).

### Recurrence

Any goal type can be **recurring**: once, daily, weekly, monthly, or “forever”. Recurring goals are triggered by the cron job `/api/cron/recurring-goals` (runs every minute). The system creates the next run when due and executes it.

---

## Part 3: How Users Interact (Modes & Surfaces)

### Chat modes (THINK / PREPARE / EXECUTE)

When the user sends a message, the system decides:

- **THINK:** Answer, draft, or research only. No execution. No goal/run created.
- **PREPARE:** Generate a plan and show it; execution starts only after user approval. Used for higher-risk or “show me first” requests.
- **EXECUTE:** Generate plan and run within policy/caps. Goal and run are created; steps execute (with optional step-level approval).

Mode can be influenced by user settings (e.g. “execution mode” preference) and by intent (e.g. high-risk actions may force PREPARE).

### Main surfaces (pages)

| Route | Purpose |
|-------|--------|
| `/` | Root; often redirects to landing or app. |
| `/landing` | Marketing/landing page. |
| `/auth/login` | Login (e.g. Google OAuth). |
| `/app` | Main app: chat + execution UI (primary surface). |
| `/demo` | Demo chat (can be used without full auth for trials). |
| `/goals` | List of user’s goals. |
| `/goals/[id]` | Single goal: detail, events, run status, share. |
| `/goals/[id]/trace` | Execution trace/timeline for a run. |
| `/goals/[id]/share` | Share goal or proof. |
| `/goal/get-clients/start` | Start “Get Me Clients” goal. |
| `/goal/apply-jobs/start` | Start “Apply to Jobs” goal. |
| `/goal/run-social/start` | Start “Run Social” goal. |
| `/goal/custom/start` | Start custom execution goal. |
| `/approvals` | Queue of steps waiting for user approval (approve/deny). |
| `/connect` | Connect integrations (Gmail, Slack, etc.). |
| `/connectors` | Manage connectors (OAuth, API keys). |
| `/settings` | Account, profile, execution mode, billing, notifications. |
| `/account` | Account management. |
| `/dashboard` | Dashboard view. |
| `/activity` | Activity log. |
| `/pricing` | Pricing/plans. |
| `/marketplace` | Marketplace (packs/skills). |
| `/assignments` | Assignments (e.g. assigned work). |
| `/assign/[slug]` | Delegation assign flow (e.g. by slug). |
| `/onboarding`, `/onboarding/beta`, `/onboarding/first-win`, `/onboarding/simple` | Onboarding flows. |
| `/setup`, `/setup/profile` | Setup and profile. |
| `/admin/invites`, `/admin/status` | Admin: invites, status. |
| `/dev/*` | Dev: bug bash, connectors, incidents, operator review, perf, QA, trace. |
| `/r/[id]`, `/r/outcome/[id]`, `/r/brief/[id]`, `/r/before-after/[id]`, `/r/proof/share` | Public sharing: shared run, outcome, brief, before-after, proof. |
| `/gallery` | Gallery (e.g. shared artifacts). |
| `/builder` | Builder (e.g. flow builder). |
| `/projects` | Projects. |
| `/home` | Home. |
| `/internal/human-test` | Internal human testing. |

### Approvals

- When the system is in PREPARE mode or a step requires approval, the user sees a pending step (e.g. on `/approvals` or in-context).
- User can **approve** or **deny**. On approve, execution continues; on deny, run can pause or terminate depending on logic.
- Approval state and history are tracked and auditable.

### Delegation

- **Delegation link:** User creates a link (e.g. via `/api/delegation/link`). Others (who may not have an account) can open the link and submit a “responsibility” (e.g. “Please do X for me”).
- **Intakes:** Submissions create **delegation intakes** (pending). User sees them and can **approve** or **decline** (e.g. `/api/delegation/intakes/[id]/approve` or `decline`).
- On approve, the system can create a goal and run (e.g. `createGoalFromIntent`) so the requested work is executed. Status is tracked (pending → approved/declined).

---

## Part 4: Execution Primitives (What Actually Runs)

These are the capabilities the engine can execute.

### Email (Gmail)

- **Send email** via Gmail API (user connects Google; OAuth).
- **Track sent emails** (stored for receipts and follow-up).
- **Follow-ups:** System can send follow-up emails according to plan/cadence.
- **Calendly (or similar):** Links can be included for scheduling.
- **Reply polling:** Cron `/api/cron/poll-replies` polls Gmail for replies so the system can update state (e.g. “replied”, “meeting booked”).
- **Caps:** Daily send limits per plan (FREE/PRO/ELITE). Enforced server-side.

### Lead sourcing

- **Import:** CSV upload or paste. Leads are deduplicated and validated (e.g. email format).
- **Discovery (PRO/ELITE):** Optional discovery from public sources. No LinkedIn scraping; no login-required sources. Source and method are labeled.
- **Storage:** Leads are stored per goal/user; used for outreach and reporting.

### Calendar

- **Sync:** Calendar sync (e.g. Google Calendar) so the system knows availability and events.
- **Respond:** System can respond to calendar invites (e.g. accept/decline) via `/api/calendar/respond` and sync via `/api/calendar/sync`.

### Browser (Playwright)

- **Form filling:** Fill web forms (e.g. job applications, signups).
- **Navigation:** Go to URLs, click, type.
- **Approval gates:** Sensitive actions (e.g. submit application) can require user approval before execution.
- **Browser tasks:** Tasks are created and tracked (e.g. `/api/browser/tasks`). User can pair a browser (extension) for assisted execution.

### Human-in-the-loop

- **Prepare:** Show plan; user approves before any execution.
- **Step-level approval:** Certain steps can be gated; user approves or denies in the approvals queue.
- **Resume:** If execution is paused (e.g. waiting for OAuth or user input), user can complete the step and resume (e.g. `/api/execution/resume`, `/api/goals/[id]/resume`).
- All approval/deny and resume events are logged.

### Voice (Twilio)

- **Outbound calls:** Initiate calls (e.g. `/api/voice/call`).
- **Callbacks:** Status, recording, transcription, voicemail, DTMF handled via webhooks (e.g. `/api/voice/status-callback`, `recording-callback`, `transcription-callback`, `voicemail-callback`, `dtmf-callback`).
- **Disposition:** Call disposition can be recorded (e.g. `/api/voice/disposition`).

### Video & audio (non-voice)

- **Upload:** Video and audio upload (e.g. `/api/video/upload`, `/api/audio/upload`).
- **Process:** Processing pipelines (e.g. `/api/video/process`, `/api/audio/process`).
- **Transcripts:** Audio transcripts (e.g. `/api/audio/transcripts/[transcriptId]`). Video processings (e.g. `/api/video/processings/[processingId]`).

---

## Part 5: Integrations (Connectors)

Connectors provide the OAuth or API access the execution layer needs.

### OAuth connectors

| Connector | What it enables |
|-----------|------------------|
| **Google** | Gmail, Calendar, Drive, Docs, Sheets. Used for email send/sync, calendar sync/respond. |
| **Slack** | Send messages, create channels. Slack sync via `/api/slack/sync`. |
| **Notion** | Create pages, update databases. |
| **Zoom** | Meeting management. OAuth callback at `/api/auth/zoom/callback`. |
| **Salesforce** | CRM operations. OAuth callback at `/api/auth/salesforce/callback`. |

### Native / API connectors

| Connector | What it enables |
|-----------|------------------|
| **Microsoft 365** | Outlook, calendar, etc. |
| **GitHub** | Repo operations. |
| **Shopify** | Store operations. |
| **Stripe** | Billing (we use Stripe for subscriptions; connector can support other Stripe operations). |
| **Salesforce** | CRM (native connector in addition to OAuth). |
| **Pipedrive** | CRM. |
| **Trello** | Boards, cards. |
| **Asana** | Tasks, projects. |
| **Jira** | Issues, projects. |
| **Dropbox** | File storage. |

### API key connectors

| Connector | What it enables |
|-----------|------------------|
| **HubSpot** | CRM operations (API key). |

### Browser connector

- **Browser:** Fallback when no API exists. Uses Playwright; can pair with a browser extension for user-assisted steps (e.g. `/api/browser/pair`, extension actions, WebSocket at `/api/extension/ws`).

### Search / discovery

- **SERPAPI / Search API:** Optional env `SERPAPI_API_KEY` or `SEARCH_API_KEY` for web search (e.g. research, discovery).
- **Twitter:** Optional `TWITTER_*` env for social posting; falls back to browser if not set.

### How connectors are used

- User connects an integration (e.g. Gmail) from **Connect** or **Connectors**.
- Execution pipeline calls the connector registry to find a connector for an action (e.g. “send_email” → Gmail). If no connector is connected or healthy, run can pause and wait for auth (stored in `run_waits`); after user completes OAuth, run is resumed.

---

## Part 6: APIs (Backend Capabilities)

Grouped by area. All are Next.js API routes under `/app/api/`.

### Goals & execution

| Route | Purpose |
|-------|--------|
| `POST /api/goals/execute` | Execute a goal (fixed or custom). Body: goalType, input, optional intentEnvelope. Creates goal + run, runs pipeline. |
| `GET/POST /api/goals` | List or create goals. |
| `GET /api/goals/[id]` | Get goal. |
| `POST /api/goals/[id]/run` | Start/trigger a run for a goal. |
| `POST /api/goals/[id]/pause` | Pause run. |
| `POST /api/goals/[id]/resume` | Resume run. |
| `POST /api/goals/[id]/stop` | Stop run. |
| `GET /api/goals/[id]/active-run` | Get active run for goal. |
| `GET /api/goals/[id]/events` | Event timeline for run(s). |
| `GET /api/goals/[id]/trace` | Execution trace. |
| `POST /api/goals/[id]/approve-step`, `deny-step` | Approve or deny a step. |
| `POST /api/goals/[id]/bulk-approve` | Bulk approve steps. |
| `GET /api/goals/[id]/next-actions` | Next actions for the run. |
| `GET /api/goals/[id]/deliverables` | Deliverables for the goal. |
| `GET /api/goals/[id]/leads` | Leads for the goal. |
| `POST /api/goals/[id]/leads/import` | Import leads (CSV/paste). |
| `GET /api/goals/[id]/metrics` | Metrics. |
| `GET /api/goals/[id]/usage` | Usage for the goal. |
| `POST /api/goals/[id]/toggle-public` | Toggle public sharing. |
| `GET /api/goals/[id]/steps/[stepId]/preview` | Preview a step. |
| `POST /api/goals/[id]/pause-recurring`, `resume-recurring` | Pause/resume recurring schedule. |
| `POST /api/goals/[id]/cancel-next` | Cancel next scheduled run. |
| `POST /api/goals/bulk-approve` | Bulk approve across goals. |
| `GET /api/goals/recent-events` | Recent events across goals. |

### Execution control

| Route | Purpose |
|-------|--------|
| `POST /api/execution/approve` | Approve an execution (e.g. create goal from intent envelope). |
| `POST /api/execution/resume` | Resume a paused run (e.g. after OAuth or user input). |
| `GET /api/execution/stream` | Stream execution events. |
| `POST /api/execution/global-kill` | Global kill (e.g. stop all runs for user). |
| `GET /api/execution/health` | Execution health check. |

### Conversation & intent

| Route | Purpose |
|-------|--------|
| `POST /api/conversation/stream` | Main chat: streamed response. Can trigger execution (EXECUTE mode) via createGoalFromIntent. |
| `POST /api/demo/conversation/stream` | Demo chat stream. |
| `POST /api/intent/override` | Override intent (e.g. force mode or action). |

### Delegation

| Route | Purpose |
|-------|--------|
| `POST /api/delegation/link` | Create delegation link. |
| `GET /api/delegation/intakes` | List intakes. |
| `POST /api/delegation/intakes/[id]/approve` | Approve intake (can create goal + run). |
| `POST /api/delegation/intakes/[id]/decline` | Decline intake. |
| `POST /api/delegation/intake` | Submit an intake (e.g. from public link). |

### Auth (OAuth)

| Route | Purpose |
|-------|--------|
| `GET /api/auth/google`, `callback` | Google OAuth (Gmail, Calendar, etc.). |
| `GET /api/auth/slack`, `callback` | Slack OAuth. |
| `GET /api/auth/zoom`, `callback` | Zoom OAuth. |
| `GET /api/auth/salesforce`, `callback` | Salesforce OAuth. |

### Gmail & calendar

| Route | Purpose |
|-------|--------|
| `POST /api/gmail/send` | Send email via Gmail. |
| `POST /api/gmail/sync` | Sync Gmail state. |
| `POST /api/calendar/sync` | Sync calendar. |
| `POST /api/calendar/respond` | Respond to calendar invite. |

### Browser & extension

| Route | Purpose |
|-------|--------|
| `GET /api/browser/health` | Browser operator health. |
| `POST /api/browser/pair` | Pair browser (e.g. extension). |
| `GET/POST /api/browser/tasks`, `tasks/[id]` | Browser tasks (create, get). |
| `GET /api/browser/introspect`, `introspect/request` | Introspect request (e.g. for extension). |
| `POST /api/extension/action` | Extension action. |
| `GET /api/extension/status` | Extension status. |
| `GET /api/extension/pair` | Extension pair. |
| WebSocket `/api/extension/ws` | Extension WebSocket. |

### Billing (Stripe)

| Route | Purpose |
|-------|--------|
| `POST /api/stripe/create-checkout` | Create Stripe checkout session. |
| `POST /api/stripe/create-checkout-plan` | Create checkout for a plan. |
| `POST /api/stripe/create-portal` | Customer portal (manage subscription). |
| `POST /api/stripe/webhook` | Stripe webhooks (subscription updates, etc.). |
| `POST /api/billing/refresh-plan` | Refresh user plan from Stripe. |

### Cron (scheduled jobs)

| Route | Schedule (Vercel) | Purpose |
|-------|-------------------|--------|
| `/api/cron/recurring-goals` | Every minute | Start next run for due recurring goals. |
| `/api/cron/poll-replies` | Every 2 min | Poll Gmail for replies (Get Clients). |
| `/api/cron/watchdog` | Every 3 min | Find stale runs; recover or mark “needs you”. |
| `/api/cron/monitors` | Every 5 min | Run monitors (e.g. health checks). |
| `/api/cron/daily-plan` | 6:00 daily | Daily plan generation. |
| `/api/cron/rebalance` | Every 4 hours | Rebalance (e.g. queues or resources). |
| `/api/cron/process-email-queue` | (if configured) | Process email queue. |
| `/api/cron/reconcile-subscriptions` | (if configured) | Reconcile Stripe subscriptions. |

All cron routes should be secured with `CRON_SECRET`.

### Memory & profile

| Route | Purpose |
|-------|--------|
| `GET/POST /api/memory` | Get or store memory. |
| `POST /api/memory/preference` | Store preference. |
| `POST /api/memory/correct` | Correct memory. |
| `POST /api/memory/forget` | Forget memory. |
| `GET /api/memory/review` | Review memory. |
| `GET/POST /api/profile` | Get or update profile. |
| `POST /api/profile/bootstrap` | Bootstrap profile. |
| `GET/POST /api/user/execution-mode` | Get or set execution mode (THINK/PREPARE/EXECUTE). |
| `GET /api/user/plan` | Get user plan. |
| `GET /api/user/has-identity`, `identities` | Identity checks. |

### Proof, artifacts, sharing

| Route | Purpose |
|-------|--------|
| `GET/POST /api/artifacts` | List or create artifacts. |
| `POST /api/proof/export` | Export proof. |
| `POST /api/proof/share` | Share proof (e.g. public URL). |

### Voice (Twilio)

| Route | Purpose |
|-------|--------|
| `POST /api/voice/call` | Initiate call. |
| `POST /api/voice/disposition` | Record disposition. |
| `POST /api/voice/status-callback` | Status callback. |
| `POST /api/voice/recording-callback` | Recording callback. |
| `POST /api/voice/transcription-callback` | Transcription callback. |
| `POST /api/voice/voicemail-callback` | Voicemail callback. |
| `POST /api/voice/dtmf-callback` | DTMF callback. |
| `GET/POST /api/voice/twiml` | TwiML for Twilio. |

### Video & audio (upload/process)

| Route | Purpose |
|-------|--------|
| `POST /api/video/upload` | Upload video. |
| `POST /api/video/process` | Process video. |
| `GET /api/video/processings/[processingId]` | Get processing status. |
| `POST /api/audio/upload` | Upload audio. |
| `POST /api/audio/process` | Process audio. |
| `GET /api/audio/transcripts/[transcriptId]` | Get transcript. |

### Notifications & referrals

| Route | Purpose |
|-------|--------|
| `GET/POST /api/notifications` | List or create notifications. |
| `POST /api/notifications/push` | Push notification. |
| `GET /api/referrals/code` | Get referral code. |
| `GET /api/referrals/list` | List referrals. |
| `POST /api/referrals/use` | Use referral code. |

### Other

| Route | Purpose |
|-------|--------|
| `GET /api/healthz` | Liveness (e.g. returns { status: "ok" }). |
| `GET /api/readyz` | Readiness. |
| `GET /api/version` | App version. |
| `POST /api/undo` | Undo / action reversal. |
| `POST /api/action-reversal/reverse` | Reverse an action. |
| `POST /api/action-reversal/mitigation` | Mitigation for reversal. |
| `GET /api/connectors`, `connectors/[name]/health`, `connectors/health` | Connector list and health. |
| `GET /api/trust/decisions`, `recovery-history`, `reliability` | Trust and reliability. |
| `GET /api/monitoring/health`, `metrics` | Monitoring. |
| `GET /api/system/status` | System status. |
| `POST /api/commands/execute` | Execute command. |
| `GET /api/explainability` | Explainability. |
| `GET/POST /api/confidence-dial` | Confidence dial. |
| `GET /api/developer/api-key` | Developer API key. |
| `GET /api/reliability/contract`, `run/[runId]` | Reliability contract and run. |
| `GET /api/responsibility/summary` | Responsibility summary. |
| `POST /api/sandbox/execute` | Sandbox execute. |
| `GET /api/sandbox/runs/[runId]` | Sandbox run status. |
| `GET /api/assignments`, `assignments/upload`, `assignments/[id]/draft-section`, `assignments/[id]/generate-outline` | Assignments. |
| `GET /api/workspaces/[workspaceId]/analytics` | Workspace analytics. |
| `POST /api/workspaces/[workspaceId]/audit/export`, `verify` | Workspace audit export/verify. |
| `POST /api/admin/kill-switch` | Admin kill switch. |
| `GET /api/actions/[id]/approve`, `override` | Action approve/override. |
| `GET /api/beta/check-day2` | Beta day-2 check. |
| `POST /api/daily-plan/generate` | Generate daily plan. |
| `POST /api/daily-summary` | Daily summary. |
| `GET /api/onboarding/golden-task` | Onboarding golden task. |
| `POST /api/golden-first-task/execute` | Golden first task execute. |
| `POST /api/orchestrator/run` | Orchestrator run. |
| Dev: `trace`, `replay`, `test-connector`, `debug-bundle`, `perf/summary`, `connectors` | Development and debugging. |

---

## Part 7: Safety, Compliance & Governance

### Policy engine

- **Location:** `lib/executeos/execution-policy.ts`.
- **Role:** No execution without policy approval. Before running steps, the engine checks:
  - Plan limits (FREE/PRO/ELITE: e.g. max steps, max emails per day).
  - Daily caps (emails, actions) per user/plan.
  - Rate limits (e.g. per scope, per user/IP) using `rate_limits` table.
  - Risk level: high-risk actions can require explicit approval (PREPARE or step-level approve).
- **Execution mode:** User can set default mode (THINK / PREPARE / EXECUTE). Policy can still force PREPARE for certain intents.

### Audit

- **Location:** `lib/executeos/audit.ts` (and related).
- **Logged:** Capability executions, policy decisions, cap checks, approval requests, execution pauses/resumes.
- **Use:** Explainability, compliance, and “every decision is explainable.”

### Compliance rules

- **We do:** Use only public data; rate limit discovery; validate emails; deduplicate leads; label source and method; require approval for high-risk actions; log every action.
- **We don’t:** LinkedIn scraping; login-required sources; private data extraction; unvalidated storage; silent failures; unlogged actions.

### Rate limiting

- **Table:** `rate_limits`. Scopes include artifacts, delegation_intake, delegation_approve, profile.
- **Enforcement:** `lib/rate-limit.ts` checks before allowing operations (e.g. create artifact, approve delegation).

### Delegation status

- **Table:** `delegation_intakes` with columns e.g. `approved_at`, `declined_at`, `goal_id`, `run_id`, and status constraint (`pending` | `approved` | `declined`).
- **Use:** Approve/decline flows and audit trail.

---

## Part 8: Monetization & Plans

### Plan tiers

| Plan | Intended use | Limits (examples) |
|------|----------------------|-------------------|
| **FREE** | Trial / preview | Very limited execution (e.g. 10 emails/day, 5 actions/day). |
| **PRO** | Real use | Higher caps (e.g. 100 emails/day, 50 actions/day). |
| **ELITE** | Power users | Higher caps, recurring goals, browser execution (e.g. 1000 emails/day, 500 actions/day). |
| **ENTERPRISE** | Teams | SLAs, compliance, team usage. |

### Enforcement

- **Server-side:** `lib/executeos/plans.ts` (or equivalent) enforces caps. No client-side-only limits.
- **On cap hit:** Execution can pause; `upgrade_required` event; CTA to upgrade; execution can auto-resume after upgrade.
- **Custom goals:** Treated as paid feature (e.g. PRO+).

### Billing flow

- **Stripe:** Checkout (`create-checkout`, `create-checkout-plan`), customer portal (`create-portal`), webhook (`webhook`) for subscription lifecycle.
- **Refresh:** `billing/refresh-plan` syncs user’s plan from Stripe so caps are up to date.

---

## Part 9: Retention & “Never Cancel” Features

### Recurring goals

- User sets recurrence: daily, weekly, monthly, or forever.
- Cron `recurring-goals` runs every minute; creates and starts the next run when due.
- User can pause/resume recurring schedule (`pause-recurring`, `resume-recurring`) or cancel next run (`cancel-next`).

### Execution memory

- **Location:** `lib/executeos/execution-memory.ts` (and related).
- **Stores:** What worked, what didn’t, user preferences, response patterns.
- **Use:** Future plans and executions can use this to improve (e.g. tone, channels, timing).

### Outcome receipts

- **Location:** `lib/executeos/execution-receipts.ts`.
- **Content:** Real receipts (not drafts): emails sent, replies received, calls booked, applications submitted, accounts created.
- **Use:** Trust and dependency; user sees concrete proof of what was done. Can be shared (e.g. public proof URLs under `/r/`).

### Public sharing

- **Tables:** `public_artifacts` (and related). Artifacts can have a `public_url`.
- **Routes:** `/r/[id]`, `/r/outcome/[id]`, `/r/brief/[id]`, `/r/before-after/[id]`, `/r/proof/share`.
- **Redaction:** Public artifact payloads are redacted so no secrets are exposed (e.g. `lib/artifacts/public-allowlist.ts`).

---

## Part 10: How It Works Technically (Pipeline & Data)

### Execution pipeline (single run)

1. **Entry:** `executeGoal(userId, goalType, input)` or `createGoalFromIntent(userId, intentEnvelope)` in `lib/executeos/engine.ts`.
2. **Goal + run:** Insert into `goals` and `execution_runs` (status `running`). Emit `intent_received` event.
3. **Leader lease:** `tryAcquireOrRenewLease(runId)` (RPC `try_acquire_run_leader_lease`) so only one instance drives this run. Heartbeat renews lease periodically.
4. **Pipeline:** `executeGoalPipeline(goalId, runId, goalType, input, intentText, constraints, userId, supabase)`:
   - **Mode:** If THINK or PREPARE, handle in mode handlers and return early (no step execution for THINK; for PREPARE, show plan and wait for approval).
   - **Plan:** `generateExecutionPlan(...)` (LLM + planner) → ordered steps.
   - **Policy:** Check execution allowed (plan limits, caps, risk). If not allowed, emit e.g. `upgrade_required` or pause.
   - **Step loop:** For each step, check pause/approval; execute capability (email, calendar, browser, etc.); emit events; handle pause (e.g. OAuth → `run_waits`, resume later).
5. **Resume:** When user completes OAuth or approval, `/api/execution/resume` or `/api/goals/[id]/resume` clears wait and calls `executeGoalPipelineResume` to continue from remaining steps.
6. **Receipts:** At end, `generateExecutionReceipts(goalId, goalType, runId)`.
7. **Recurring:** If goal is recurring, next run is scheduled and started by cron when due.

### Key DB objects

- **goals** — goal definition (type, intent_text, constraints_json, recurrence, next_run_at, status).
- **execution_runs** — run instance (goal_id, status, metadata, execution_plan, started_at). Status includes `paused` for resume.
- **execution_events** — event timeline (run_id, kind, message, data).
- **run_waits** — runs paused waiting on connector OAuth (run_id, user_id, connector_id, etc.). Cleared on resume.
- **user_preferences** — e.g. execution mode; unique on user_id (migration 098).
- **operational_profiles** — user profile (timezone, working_hours, communication_style, risk_tolerance, approval_policy, etc.).
- **rate_limits** — rate limit state (scope, ip_hash, user_id, count, window_start).
- **delegation_links** — delegation link (user_id, slug).
- **delegation_intakes** — submission (link_id, responsibility_text, status, approved_at, declined_at, goal_id, run_id).
- **public_artifacts** — shareable artifacts (user_id, type, payload_json, public_url).
- **leads**, **sent_emails**, **execution_memory**, **execution_audit**, **user_plans** — supporting data.

### Required migrations (for full execution)

- 092 (execution_runs.status), 096 (try_acquire_run_leader_lease), 098 (user_preferences unique), 101 (run_waits), 105 (operational_profiles), 106 (public_artifacts), 108 (rate_limits), 104 + 109 (delegation_links, delegation_intakes + status machine), 110 (check_applied_migrations for verify-prod-env).

---

## Part 11: Tech Stack & Key Code

- **Frontend:** Next.js 14, React, Tailwind.
- **Backend:** Next.js API routes (serverless).
- **DB:** Supabase (Postgres), RLS.
- **Auth:** Supabase Auth (e.g. Google OAuth).
- **AI:** OpenAI (planning, chat).
- **Payments:** Stripe.
- **Execution:** Gmail API, Playwright, Twilio, Supabase.

**Key files:**

- `lib/executeos/engine.ts` — `executeGoal`, `createGoalFromIntent`, `executeGoalPipeline`, `executeGoalPipelineResume`.
- `lib/executeos/planner.ts` — `generateExecutionPlan`.
- `lib/executeos/execution-policy.ts` — caps, risk, approval.
- `lib/executeos/run-leader.ts` — `tryAcquireOrRenewLease`, leader lease.
- `lib/executeos/resume-run.ts` — resume after OAuth or browser task.
- `lib/executeos/capabilities` / `capability-registry.ts` — capability execution.
- `lib/connectors/registry.ts` — connector registry (OAuth, native, browser).
- `lib/rate-limit.ts` — rate limit check.
- `lib/supabase/check-migrations-applied.ts` — RPC check for migrations (verify-prod-env).

---

## Part 12: How to Run & What’s Required

### Run locally

1. **Env:** Copy `env.example` to `.env.local`. Set at least:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `OPENAI_API_KEY`
   - `NEXT_PUBLIC_APP_URL=http://localhost:3000`
   - For Gmail: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`
   - For billing: Stripe keys and price IDs.
2. **DB:** Apply migrations in Supabase (e.g. run `scripts/run-missing-migrations.sql` and `scripts/run-110-migration.sql` in SQL Editor, or use CLI).
3. **Install and run:** `npm install` then `npm run dev`. Open http://localhost:3000.

### Verify

- `npm run verify:prod-env` — Checks env and DB (including `check_applied_migrations`). Writes `PROD_ENV_REPORT.md`.

### Production

- Deploy (e.g. Vercel). Set `NEXT_PUBLIC_APP_URL` to production URL.
- Configure cron (Vercel crons or external) for recurring-goals, poll-replies, watchdog, monitors, daily-plan, rebalance, etc., with `CRON_SECRET`.

---

## Part 13: “Everything It Can Do” — Quick Reference

| Category | What it can do |
|----------|----------------|
| **Goals** | Get Me Clients (lead gen + email), Apply to Jobs (browser apply), Run Social (content + post), Custom (free-form in chat). One-off or recurring. |
| **Modes** | THINK (no execution), PREPARE (plan then approve), EXECUTE (plan and run). |
| **Execution** | Send email (Gmail), sync/respond calendar, import/discover leads, fill forms (browser), make calls (Twilio), upload/process video and audio, run connector actions (Slack, Zoom, Salesforce, etc.). |
| **Approval** | Step-level approve/deny; PREPARE mode; delegation approve/decline. |
| **Delegation** | Create link; others submit; user approves/declines; system can create goal and run. |
| **Sharing** | Public proof/outcome/brief URLs; public artifacts (redacted). |
| **Connectors** | Google, Slack, Notion, Zoom, Salesforce; Microsoft 365, GitHub, Shopify, Stripe, Pipedrive, Trello, Asana, Jira, Dropbox; HubSpot (API key); Browser (fallback + extension). |
| **Cron** | Recurring goals (every min), poll replies (every 2 min), watchdog (every 3 min), monitors (every 5 min), daily plan (6:00), rebalance (every 4 h). |
| **Billing** | Stripe checkout, portal, webhook; FREE/PRO/ELITE/ENTERPRISE caps; server-side enforcement. |
| **Safety** | Policy engine, audit log, rate limits, compliance rules, no scraping of private sources. |
| **Retention** | Recurring goals, execution memory, outcome receipts. |

---

This is the full picture of what ExecuteOS does and how it works. Your co-founder can use this as the single reference for product scope, behavior, and operations.
