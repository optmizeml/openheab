# EXECUTIONOS — COMMITMENT OWNERSHIP ENGINE

## Overview

The Commitment Ownership Engine tracks and enforces commitments - things expected to happen in the future regardless of whether signals appear. ExecutionOS becomes the holder of operational promises.

## Core Principles

1. **Persistent Tracking**: Commitments persist even without signals
2. **Continuous Evaluation**: Every commitment evaluated continuously
3. **Automatic Follow-ups**: System follows up automatically on overdue commitments
4. **Guarantee Fusion**: Guarantees become collections of commitments
5. **Trust Progression**: Trust level upgrades based on commitment success

## Components

### 1. Commitment Model (`lib/commitment/commitment-model.ts`)

Core entity for tracking commitments:
- `title`: Description of commitment
- `category`: billing, support, contract, compliance, vendor, internal
- `expectedCadence`: once, recurring, conditional
- `expectedNextOccurrence`: When it should happen
- `toleranceWindowHours`: Hours after expected time before violation
- `ownerType`: system, vendor, human
- `source`: email, portal, manual, inferred, pattern
- `status`: healthy, due_soon, overdue, violated

**Key Functions:**
- `createCommitment()`: Create new commitment
- `getCommitments()`: Get commitments with filters
- `updateCommitmentStatus()`: Update status
- `recordCommitmentOccurrence()`: Record fulfillment
- `markCommitmentViolated()`: Mark as violated

### 2. Commitment Detection (`lib/commitment/commitment-detection.ts`)

Detects commitments from various sources:
- **Recurring Invoices**: 3+ occurrences → commitment
- **Vendor Emails**: "we will send" / "your subscription renews"
- **Support SLAs**: Response time commitments
- **Historical Patterns**: Recurring operation items
- **Guarantees**: Commitments from guarantee definitions
- **Predicted Events**: Commitments from predicted events

**Key Functions:**
- `detectCommitments()`: Main detection function
- `detectRecurringInvoices()`: Detect invoice patterns
- `detectVendorEmailCommitments()`: Parse email commitments
- `detectHistoricalPatterns()`: Find recurring patterns

### 3. Continuity Watcher (`lib/commitment/continuity-watcher.ts`)

Continuously evaluates commitments:
- Checks if violated (past tolerance window)
- Checks if due soon (within tolerance window)
- Checks if overdue (past expected but within tolerance)
- Creates operation items for violations
- Pre-emptively prepares environment
- Escalates priority when overdue

**Key Functions:**
- `evaluateCommitments()`: Evaluate all commitments
- `prepareForCommitment()`: Pre-emptive preparation
- `escalateCommitment()`: Escalate overdue commitments
- `processAllCommitments()`: Process all organizations

### 4. Vendor Accountability (`lib/commitment/vendor-accountability.ts`)

Automatic follow-ups for overdue commitments:
- **Email**: Send follow-up email
- **Portal Check**: Check vendor portal
- **Support Ticket**: Reopen/escalate ticket
- **Escalation**: Escalate to human operator

**Key Functions:**
- `followUpOnCommitments()`: Follow up on overdue
- `createFollowUpAction()`: Create and execute follow-up
- `determineFollowUpType()`: Choose appropriate follow-up

### 5. Guarantee Fusion (`lib/commitment/guarantee-fusion.ts`)

Guarantees become collections of commitments:
- If any commitment violated → guarantee broken
- If any overdue → guarantee degraded
- If any due soon → guarantee watching
- All healthy → guarantee active

**Key Functions:**
- `updateGuaranteeFromCommitments()`: Update guarantee status
- `linkCommitmentToGuarantee()`: Link commitment to guarantee
- `createCommitmentsFromGuarantee()`: Create commitments from guarantee

### 6. Trust State (`lib/commitment/trust-state.ts`)

Tracks trust level based on commitment success:
- **Observer**: Initial level
- **Assistant**: 10+ commitments, 80%+ success, 7+ days
- **Operator**: 30+ commitments, 90%+ success, 30+ days, <5 violations
- **Owner**: 50+ commitments, 95%+ success, 90+ days, <3 violations

**Key Functions:**
- `updateTrustState()`: Update trust level
- `calculateTrustLevel()`: Calculate new level
- `getTrustState()`: Get current trust state

### 7. UI Component (`components/commitment/commitments-list.tsx`)

Shows commitments instead of tasks:
- "You no longer have to remember this"
- Grouped by status (healthy, due soon, overdue, violated)
- Shows trust level and success rate
- No task language - only commitment language

## Database Schema

### `commitments`
Core commitment entity:
- Organization, title, category
- Expected cadence and next occurrence
- Tolerance window, owner type, source
- Status, guarantee link, pattern link
- Occurrence and violation counts

### `commitment_occurrences`
Tracks when commitments are fulfilled:
- Commitment ID, occurred at
- Detected via (signal, manual, verification, follow_up)
- Proof ID, verified flag

### `commitment_follow_ups`
Tracks follow-up actions:
- Follow-up type (email, portal_check, support_ticket, escalation)
- Execution run ID, status
- Created and completed timestamps

### `trust_states`
Tracks organization trust level:
- Trust level (observer, assistant, operator, owner)
- Success rate, commitment counts
- Days at current level, upgrade criteria

## API Endpoints

### `/api/org/[id]/commitments`
Commitments API:
- `GET`: Get commitments and trust state
- `POST`: Create commitment or record occurrence

### `/api/cron/commitment-watcher`
CRON job:
- Detect new commitments
- Evaluate existing commitments
- Follow up on overdue commitments
- Update trust states

## Integration Points

### Detection Integration
- Detects from operation items (recurring patterns)
- Detects from predicted events
- Detects from guarantees
- Detects from vendor emails

### Evaluation Integration
- Creates operation items for violations
- Degrades guarantees when commitments violated
- Pre-emptively prepares environment

### Follow-up Integration
- Executes follow-up actions via execution engine
- Creates operation items for follow-ups
- Tracks follow-up success

### Guarantee Integration
- Guarantees become collections of commitments
- Commitment violations degrade guarantees
- Guarantee status reflects commitment health

## Workflow

1. **Detection**: System detects commitments from various sources
2. **Tracking**: Commitments tracked continuously
3. **Evaluation**: Status updated based on time windows
4. **Follow-up**: Automatic follow-ups for overdue commitments
5. **Guarantee Update**: Guarantee status reflects commitment health
6. **Trust Update**: Trust level updated based on success rate

## Example Flow

1. **Detection**: System detects monthly invoice pattern (3 occurrences)
2. **Commitment Created**: "Monthly invoice from vendor.com" commitment created
3. **Tracking**: System tracks expected next occurrence
4. **Due Soon**: Status changes to "due_soon" when approaching
5. **Overdue**: Status changes to "overdue" if not received
6. **Follow-up**: System checks vendor portal automatically
7. **Violation**: If still missing after tolerance window, marked violated
8. **Operation Item**: High-priority operation item created
9. **Guarantee**: If linked to guarantee, guarantee degraded
10. **Trust**: Trust level may downgrade if violations increase

## Done When

ExecutionOS detects missing expected events and acts before the user realizes something didn't happen.
