# EXECUTIONOS — INITIATIVE ENGINE (PROACTIVE WORK LAYER)

## Overview

The Initiative Engine enables ExecutionOS to generate valuable work without user requests, while respecting policy and safety. It notices obligations and completes them proactively.

## Core Principles

1. **Proactive Detection**: System detects work opportunities from multiple sources
2. **Policy Respect**: All actions respect user policies and safety guardrails
3. **Silent Execution**: Safe actions execute without immediate notification
4. **User Protection**: Never acts proactively when conditions are unsafe
5. **Learning**: System learns user patterns to increase confidence over time

## Components

### 1. Obligation Detection (`lib/initiative/obligation-detection.ts`)

Detects proactive work opportunities from:
- **Emails**: Receipts, notices, confirmations
- **Account Portals**: Billing, support, subscriptions
- **Historical Patterns**: Recurring obligations
- **Calendar Events**: Upcoming deadlines
- **Previous Actions**: Unfinished outcomes needing follow-up

**Key Functions:**
- `detectObligationCandidates(userId)`: Runs all detection sources
- `detectFromEmails(userId)`: Scans email for patterns
- `detectFromAccountPortals(userId)`: Checks connected portals
- `detectFromHistoricalPatterns(userId)`: Finds recurring obligations
- `detectFromCalendar(userId)`: Checks calendar events
- `detectFromPreviousActions(userId)`: Follows up on unfinished outcomes

### 2. Actionability Filter (`lib/initiative/actionability-filter.ts`)

Filters candidates based on:
- Policy rules (from Policy Brain)
- Risk level
- Confidence level
- Reversibility
- User expectation protection

**Key Functions:**
- `filterActionability(candidate)`: Determines if candidate can be auto-executed
- `processPendingCandidates(userId)`: Processes all pending candidates

**Actionability Statuses:**
- `safe_auto`: Can execute silently
- `medium_approval`: Requires user approval
- `unsafe_awareness`: Just notify, don't execute

### 3. Silent Execution (`lib/initiative/silent-execution.ts`)

Executes safe candidates without immediate notification:
- Completes work in background
- Verifies completion
- Notifies user only after success

**Key Functions:**
- `executeSilently(userId, candidateId)`: Executes a candidate
- `processSilentExecutions(userId)`: Processes all safe_auto candidates

### 4. Follow-up Tracker (`lib/initiative/follow-up-tracker.ts`)

Tracks unfinished outcomes and re-checks until resolved:
- Refund promised → check until received
- Ticket open → check until closed
- Pending confirmation → check until confirmed
- Awaiting response → check until responded

**Key Functions:**
- `createUnfinishedOutcome(userId, outcome)`: Creates tracking record
- `checkUnfinishedOutcomes(userId)`: Re-checks all unfinished outcomes
- `markOutcomeResolved(outcomeId)`: Marks outcome as resolved

### 5. Pattern Learning (`lib/initiative/pattern-learning.ts`)

Learns user behaviors to increase initiative confidence:
- Always cancels trials
- Always downloads invoices
- Always disputes charges
- Always reviews price changes

**Key Functions:**
- `observeAction(userId, actionType, domain)`: Records user action
- `getUserPatterns(userId)`: Gets learned patterns
- `getPatternConfidenceBoost(userId, candidateType)`: Returns confidence boost

### 6. User Expectation Protection (`lib/initiative/user-expectation-protection.ts`)

Never acts proactively when:
- New category (user hasn't seen this type)
- Large amount involved
- Policy requires asking
- High uncertainty (low confidence)

**Key Functions:**
- `checkUserExpectationProtection(candidate)`: Checks if safe
- `applyProtection(candidate)`: Applies protection and updates status

### 7. Initiative Feed (`lib/initiative/initiative-feed.ts`)

Chronological feed of proactive actions:
- Handled automatically
- Followed up automatically
- Prevented automatically

**Key Functions:**
- `addToInitiativeFeed(item)`: Adds item to feed
- `getInitiativeFeed(userId, limit)`: Gets feed items
- `getFeedSummary(userId)`: Gets summary counts

## Database Schema

### `obligation_candidates`
Stores detected work opportunities with:
- `type`: refund_pending, trial_ending, invoice_available, etc.
- `source`: email, account_portal, historical_pattern, etc.
- `confidence`: 0-1
- `time_sensitivity`: low, medium, high, urgent
- `user_impact_score`: 0-100
- `actionability_status`: pending, safe_auto, medium_approval, unsafe_awareness, executed, dismissed

### `unfinished_outcomes`
Tracks work needing follow-up:
- `outcome_type`: refund_promised, ticket_open, pending_confirmation, awaiting_response
- `expected_resolution_date`: When to check again
- `last_checked_at`: Last check time
- `check_count`: Number of checks performed

### `personal_patterns`
Stores learned user behaviors:
- `pattern_type`: always_cancels_trials, always_downloads_invoices, etc.
- `confidence`: 0-1
- `occurrence_count`: Number of times observed

### `initiative_feed`
Chronological log of proactive actions:
- `feed_type`: handled_automatically, followed_up_automatically, prevented_automatically
- `title`, `description`: Human-readable content
- `occurred_at`: When action occurred

## API Endpoints

### `POST /api/initiative/detect`
Manually trigger obligation candidate detection

### `GET /api/initiative/feed`
Get initiative feed for current user
- Query params: `limit`, `summary`

### `GET /api/initiative/candidates`
Get obligation candidates
- Query params: `status` (default: pending)

### `POST /api/initiative/candidates`
Process candidates
- Body: `{ action: 'process' | 'execute', candidateId?: string }`

### `GET /api/cron/initiative-engine`
CRON job to run detection and processing
- Requires: `Authorization: Bearer ${CRON_SECRET}`

## UI Components

### `InitiativeFeed` (`components/initiative/initiative-feed.tsx`)
Displays chronological feed of proactive actions with:
- Summary counts (handled, followed up, prevented)
- Individual feed items with icons and timestamps
- Empty state when no actions

**Usage:**
```tsx
<InitiativeFeed userId={userId} limit={20} showSummary={true} />
```

## Integration Points

### Policy Brain Integration
- Uses `makeDecision()` from Policy Brain to determine actionability
- Respects user policies and exceptions
- Applies safety guardrails

### Execution Engine Integration
- Uses `executeGoal()` to execute proactive work
- Converts candidates to goal types and intents
- Tracks execution results

### Pattern Learning Integration
- Observes user actions via `observeAction()`
- Boosts confidence for learned patterns
- Increases initiative confidence over time

## CRON Schedule

The Initiative Engine runs periodically via `/api/cron/initiative-engine`:
1. Detect obligation candidates from all sources
2. Process actionability for pending candidates
3. Execute safe candidates silently
4. Check unfinished outcomes for resolution

## Safety Guarantees

1. **Never acts proactively when:**
   - New category (user hasn't seen this type)
   - Large amount involved (>$100)
   - Policy requires asking
   - High uncertainty (confidence < 0.5)

2. **Always notifies when:**
   - Action requires approval
   - Action is unsafe
   - New category detected

3. **Silent execution only when:**
   - Policy allows auto-execution
   - Confidence is high
   - Action is reversible
   - User has seen this category before

## Example Flow

1. **Detection**: System detects "trial ending" email
2. **Actionability**: Checks policy → safe_auto (user always cancels trials)
3. **Protection**: Checks user expectation → safe (not new category)
4. **Execution**: Silently cancels trial subscription
5. **Verification**: Verifies cancellation succeeded
6. **Notification**: Adds to initiative feed: "Handled: Cancelled trial subscription"
7. **Learning**: Observes action → increases pattern confidence

## Done When

User experiences work completed they never requested, and keeps the system enabled permanently.
