# ExecuteOS: The Execution Layer for Humans

**ExecuteOS is not a tool. It's not an assistant. It's not a workflow builder.**

**ExecuteOS is THE PLACE HUMANS OFFLOAD RESPONSIBILITY.**

## The Promise

**"Tell us what you want handled. We do it."**

## What This Is

ExecuteOS is a category-defining execution platform that handles real responsibilities for humans. Users declare intent, and the system executes—actually executes—real actions to achieve outcomes.

### Core Philosophy

- **Execute-First**: Real actions > drafts. If something can be executed, execute it.
- **No Dead Ends**: Every blocked state has an explanation, CTA, and resume path.
- **Everything is a Goal**: Fixed goals and custom goals run through the same engine.
- **Users Never Configure**: They declare intent. The system decides how to execute.

## How Execution Works

### Universal Goal Model

Every goal conforms to:

```typescript
ExecutionGoal {
  id: string
  userId: string
  goalType: 'GET_CLIENTS' | 'APPLY_JOBS' | 'RUN_SOCIAL' | 'CUSTOM_EXECUTION'
  intentText: string          // Always present
  constraints: {
    budget?: number
    speed?: 'fast' | 'normal' | 'careful'
    riskTolerance?: 'low' | 'medium' | 'high'
    platforms?: string[]
    recurrence?: 'once' | 'daily' | 'weekly' | 'monthly' | 'forever'
  }
  status: 'pending' | 'running' | 'paused' | 'completed' | 'failed'
}
```

### Execution Pipeline

**Intent → Plan → Execute → Learn**

1. **Intent Reception**: User declares what they want
2. **Planning**: System breaks it into ordered steps
3. **Policy Check**: Can we execute? What's the risk?
4. **Execution**: Real actions, not simulations
5. **Learning**: System remembers what worked

### Execution Primitives

**1. Email Execution** ✅
- Real Gmail sending via Gmail API
- Reply polling (cron job)
- Follow-ups and Calendly links
- Deliverability safeguards
- Plan-based caps

**2. Lead Sourcing** ✅
- CSV/paste import
- Auto discovery from public sources (PRO/ELITE)
- Deduplication and validation
- Full transparency on source

**3. Browser Execution** ⏳
- Form filling (Playwright)
- Job applications
- Account setup
- Approval gates for safety

**4. Human-in-the-Loop** ⏳
- Prepare actions
- Queue for approval
- Assist execution
- Track everything

## Execution Governance (The Moat)

### Policy Engine

**No adapter executes without policy approval.**

The execution policy engine (`lib/executeos/execution-policy.ts`) enforces:
- Plan limits (FREE/PRO/ELITE)
- Daily caps (emails, actions)
- Rate limits
- Approval thresholds
- Safety rules

### Auditability

**Every action is logged. Every decision is explainable.**

The audit system (`lib/executeos/audit.ts`) logs:
- Capability executions
- Policy decisions
- Cap checks
- Approval requests
- Execution pauses/resumes

This is REQUIRED for enterprise trust and acquisition value.

## Safety & Compliance

### What We Do

✅ Extract public business information  
✅ Use only publicly available data  
✅ Rate limit all discovery requests  
✅ Validate all emails before storage  
✅ Deduplicate leads automatically  
✅ Clear labeling of source and method  
✅ Require approval for high-risk actions  
✅ Log every action for auditability  

### What We Don't Do

❌ LinkedIn scraping  
❌ Login-required sources  
❌ Private data extraction  
❌ Aggressive rate limiting  
❌ Unvalidated data storage  
❌ Silent failures  
❌ Unlogged actions  

## Retention: "Never Cancel" Features

### 1. Recurring Responsibilities

Users can say:
- "Handle this every day"
- "Run this forever"
- "Always keep this done"

Goals persist and self-correct via cron job (`/api/cron/recurring-goals`).

### 2. Execution Memory

System learns from outcomes (`lib/executeos/execution-memory.ts`):
- What worked
- What didn't
- User preferences
- Response patterns

Future executions improve automatically.

### 3. Outcome Receipts

Not drafts. Real receipts (`lib/executeos/execution-receipts.ts`):
- Emails sent
- Replies received
- Calls booked
- Applications submitted
- Accounts created

Builds trust and dependency.

## Monetization

### Plans

- **FREE**: Preview mode, very limited execution (10 emails/day, 5 actions/day)
- **PRO**: Real execution, daily caps (100 emails/day, 50 actions/day)
- **ELITE**: High caps, recurring goals, browser execution (1000 emails/day, 500 actions/day)
- **ENTERPRISE**: SLAs, compliance, team usage

### Paywall Logic

- Caps enforced server-side (`lib/executeos/plans.ts`)
- On cap hit: pause execution, emit `upgrade_required` event, show CTA, auto-resume after upgrade
- Custom goals = paid feature

## Architecture

### Core Files

- `lib/executeos/engine.ts` - Universal execution engine
- `lib/executeos/planner.ts` - Intent decomposition
- `lib/executeos/capabilities.ts` - Capability registry
- `lib/executeos/execution-policy.ts` - Policy engine
- `lib/executeos/audit.ts` - Audit logging
- `lib/executeos/execution-memory.ts` - Learning system
- `lib/executeos/execution-receipts.ts` - Outcome receipts

### Database Schema

- `goals` - Goal definitions with intent and constraints
- `execution_runs` - Execution run instances
- `execution_events` - Event timeline
- `outcome_metrics` - Outcome counters
- `leads` - Lead management
- `sent_emails` - Email tracking
- `execution_memory` - Learning data
- `execution_audit` - Audit logs
- `user_plans` - Plan tiers and caps

## Setup

### Environment Variables

See `.env.example` for required variables:
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` - Gmail OAuth
- `OPENAI_API_KEY` - LLM for planning
- `STRIPE_SECRET_KEY` - Payments
- `CRON_SECRET` - Cron job authentication

### Database Migrations

Run migrations in order:
1. `010_executeos_core.sql` - Core schema
2. `011_get_clients_gmail.sql` - Email tracking
3. `013_universal_execution.sql` - Universal execution
4. `014_deliverables.sql` - Deliverables
5. `015_user_plans.sql` - Plans and caps
6. `016_leads.sql` - Lead sourcing
7. `017_recurring_goals.sql` - Recurring goals and memory

### Cron Jobs

Configure in `vercel.json`:
- `/api/cron/poll-replies` - Every 2 minutes
- `/api/cron/recurring-goals` - Every minute

## Extending ExecuteOS

### Add New Capability

1. Add to `Capability` type in `lib/executeos/capabilities.ts`
2. Implement `checkCapability` and `executeCapability`
3. Add to planner's capability mapping
4. Update policy engine if needed

### Add New Goal Type

1. Add to `GoalType` in `lib/executeos/engine.ts`
2. Add planning logic in `lib/executeos/planner.ts`
3. Add receipt generation in `lib/executeos/execution-receipts.ts`
4. Update UI if needed

### Add Recurring Pattern

1. Add to `recurrence` enum in migration
2. Update `calculateNextRun` in `/api/cron/recurring-goals`
3. Update constraints interface

## Quality Bar

- First execution starts within 5 seconds
- Users NEVER wonder "is it doing anything?"
- System feels like a HUMAN OPERATOR, not software
- Everything is explainable, visible, and controllable

## Defensibility: The $1B Moat

You're not building an AI app. You're building:

- **Intent data** - What people want handled
- **Execution data** - How it gets done
- **Outcome data** - What actually works

Across:
- Sales
- Jobs
- Social
- Operations
- Admin
- Life tasks

This dataset is:
- Non-replicable
- Non-scrapable
- Strategically priceless

Large platforms would NEED to acquire this.

---

**ExecuteOS is the execution layer for humans. It's where responsibility goes to get handled.**

For detailed implementation guides, see:
- `EXECUTEOS_PLATFORM_VISION.md` - Product vision
- `LEADS.md` - Lead sourcing system
- `UNIVERSAL_EXECUTION.md` - Universal execution architecture
- `EXECUTE_FIRST_IMPLEMENTATION.md` - Execute-first philosophy
# openheab
