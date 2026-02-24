# ExecuteOS Architecture

**Last Updated:** 2026-01-30  
**Status:** ✅ Production Ready

---

## Overview

ExecuteOS is a universal execution platform built on Next.js 14, Supabase, and Vercel. It handles real-world responsibilities for users through a combination of native connectors, browser automation, and AI-powered planning.

---

## System Architecture

### High-Level Flow

```
User Input → Router → Mode Handler → Execution Engine → Connectors → Proof Bundle
```

**Key Components:**
1. **Router** - Classifies intent (THINK/PREPARE/EXECUTE)
2. **Mode Handlers** - Process based on mode
3. **Execution Engine** - Orchestrates execution
4. **Connectors** - Execute actions (native/browser/assisted)
5. **Proof Engine** - Generates verifiable proof

---

## Core Components

### 1. Router (`lib/executeos/router.ts`)

**Purpose:** Multi-dimensional intent routing

**Dimensions:**
- **MODE:** THINK | PREPARE | EXECUTE
- **DOMAIN:** sales | admin | recruiting | client_acquisition | content | personal | work | school | home | life | business | other
- **ACTIONABILITY:** pure_content | plan_only | requires_external_action

**Features:**
- Task filter (deterministic, runs before LLM)
- Router verification
- User constitution checks
- Caching
- Circuit breaker
- Confidence thresholds

---

### 2. Mode Handlers (`lib/executeos/mode-handlers.ts`)

**THINK Mode:**
- Pure content generation
- NO planning, NO execution
- Returns content immediately
- Free (no credits)

**PREPARE Mode:**
- Planning/drafting only
- NO execution
- Returns plan with steps
- Free (no credits)

**EXECUTE Mode:**
- Plans + executes steps
- Real actions performed
- Consumes credits
- Generates proof

---

### 3. Execution Engine (`lib/executeos/engine.ts`)

**Purpose:** Universal execution pipeline

**Flow:**
1. Intent Reception
2. Planning (decompose into steps)
3. Capability Mapping (map steps to capabilities)
4. Policy Check (validate permissions)
5. Execution (real actions)
6. Proof Generation (verifiable anchors)
7. Event Emission (timeline events)

**Key Functions:**
- `executeGoal()` - Main entry point
- `executeGoalPipeline()` - Execution pipeline
- `emitEvent()` - Timeline events
- `generateProofBundle()` - Proof generation

---

### 4. Connectors (`lib/connectors/`)

**Types:**
- **Native Connectors** - Direct API integration
- **Browser Connectors** - Browser automation
- **Assisted Connectors** - Human-in-loop
- **Delegated Connectors** - Webhook/API spec

**Registry:** `lib/connectors/registry.ts`

**Base Pattern:**
- Health check
- Proof generation
- Error handling
- Idempotency
- Rate limiting

---

### 5. Proof Engine (`lib/executeos/proof-engine.ts`)

**Purpose:** Generate verifiable proof for all actions

**Proof Bundle Contains:**
- Action ID
- Timestamp
- Evidence anchors (email IDs, calendar links, etc.)
- Screenshots (for browser actions)
- API responses
- Status (completed/failed)

---

## Database Schema

### Core Tables

**`goals`**
- Goal definitions with intent and constraints
- Status: pending | running | paused | completed | failed

**`execution_runs`**
- Execution run instances
- Links to goals
- Tracks status and metrics

**`execution_events`**
- Event timeline for each run
- Kind: info | step_started | step_completed | error | etc.

**`oauth_connections`**
- OAuth tokens for connectors
- Encrypted access/refresh tokens
- Expiration tracking

**`credits_ledger`**
- Credit transactions
- Monthly allocation
- Usage tracking

**`referrals`**
- Referral codes and rewards
- Referrer/referred tracking
- Status: pending | completed

---

## API Routes

### Conversation

**`/api/conversation/stream`**
- SSE streaming endpoint
- Handles THINK/PREPARE/EXECUTE modes
- Streams events in real-time

**`/api/conversation`**
- Non-streaming endpoint
- Fallback for polling

---

### Goals

**`/api/goals`**
- Create goal
- List goals
- Update goal
- Delete goal

**`/api/goals/[id]/execute`**
- Execute goal
- Returns execution result

---

### OAuth

**`/api/auth/[provider]`**
- Initiate OAuth flow
- Returns auth URL

**`/api/auth/[provider]/callback`**
- OAuth callback
- Saves tokens
- Redirects to app

---

### Webhooks

**`/api/webhooks/stripe`**
- Stripe webhook handler
- Subscription events
- Payment events

**`/api/cron/*`**
- Cron job endpoints
- Recurring goals
- Reply polling

---

## Frontend Architecture

### Pages

**`/`** - Landing page  
**`/home`** - Main dashboard  
**`/chat`** - Chat interface  
**`/goals`** - Goals list  
**`/goals/[id]`** - Goal detail  
**`/onboarding`** - Onboarding flow  
**`/pricing`** - Pricing page  
**`/settings`** - Settings page

---

### Components

**`components/executeos/chat-interface.tsx`**
- Main chat UI
- Streaming support
- Thread management
- Drawer for approvals

**`components/executeos/execution-drawer.tsx`**
- Approval drawer
- Preview actions
- Edit before approve

**`components/executeos/share-card.tsx`**
- Shareable receipt
- Metrics display
- Referral link

---

## Infrastructure

### Hosting

**Vercel**
- Next.js deployment
- Edge Functions
- Serverless functions
- Automatic HTTPS

**Supabase**
- PostgreSQL database
- Authentication
- Row Level Security
- Real-time subscriptions

---

### Monitoring

**Sentry**
- Error tracking
- Performance monitoring
- Release tracking

**Vercel Analytics**
- Function performance
- Edge function metrics
- Deployment tracking

---

## Security

### Authentication

**Supabase Auth**
- Email/password
- OAuth providers
- Session management
- 2FA support

### Authorization

**Row Level Security (RLS)**
- Users can only access their data
- Service role for server-side operations
- Policies enforced at database level

### Secrets

**Environment Variables**
- Stored in Vercel
- Encrypted at rest
- Never committed to git
- Rotated regularly

---

## Execution Flow

### Example: "Send email to client"

1. **User Input:** "Send email to client about project update"
2. **Router:** Classifies as EXECUTE mode, sales domain
3. **Planning:** Breaks into steps:
   - Find client email
   - Draft email
   - Send email
4. **Capability Mapping:** Maps to `email.send` capability
5. **Policy Check:** Validates credits, permissions
6. **Execution:** Calls Gmail connector
7. **Proof:** Generates proof bundle (email ID, timestamp)
8. **Event:** Emits "email_sent" event
9. **Response:** Returns success with proof

---

## Scalability

### Current Limits

**Vercel:**
- 100GB bandwidth/month (Hobby)
- Unlimited functions (Pro)
- Edge functions globally distributed

**Supabase:**
- Database size: 500MB (Free) to 8GB (Pro)
- Connection pool: 60 connections
- API requests: 50K/month (Free) to unlimited (Pro)

### Scaling Strategy

**Horizontal:**
- Serverless functions auto-scale
- Database read replicas (if needed)
- CDN for static assets

**Vertical:**
- Upgrade Vercel plan
- Upgrade Supabase plan
- Add caching layer (Redis)

---

## Performance

### Targets

**First Token:** < 300ms  
**Streaming:** < 50ms per chunk  
**Execution:** < 5s for simple actions  
**Health Check:** < 2s

### Optimization

**Caching:**
- Router output cached
- Connector health checks cached
- Static pages pre-rendered

**Streaming:**
- SSE for real-time updates
- Chunked responses
- Fast-first-token UX

---

## Development

### Local Setup

```bash
npm install
cp .env.example .env.local
# Add environment variables
npm run dev
```

### Testing

```bash
npm test          # Unit tests
npm run test:e2e  # E2E tests
npm run test:trust # Trust tests
```

### Deployment

```bash
npm run build     # Build
npm run deploy    # Deploy to Vercel
```

---

## Future Enhancements

**Planned:**
- Notion connector
- Marketplace UI
- Advanced analytics
- Team collaboration
- API access (developer tier)

---

**For questions:** engineering@executeos.com
