# EXECUTIONOS — OPERATIONS INBOX LAYER (SYSTEM OF WORK)

## Overview

The Operations Inbox Layer turns ExecutionOS from a task executor into the company's operations inbox where work is received, triaged, assigned, and resolved.

## Core Principles

1. **Operational Router**: Decides who should handle work (system vs human)
2. **Unified Inbox**: All operational work flows through OperationItems
3. **Guarantee Integration**: Guarantees maintain "no unresolved items"
4. **Automatic Triage**: Uses Policy Brain and guarantees to route work
5. **Execution Attachment**: Links items to runs, proofs, and guarantees

## Components

### 1. OperationItem Model (`lib/inbox/operation-item.ts`)

Core entity representing operational responsibility:
- `source`: email, webhook, api, executionos, portal, manual
- `category`: billing, refund, access, vendor, compliance, account
- `status`: new, triaging, assigned, executing, waiting, resolved
- `handledBy`: system or human
- `priority`: low, medium, high, critical

**Key Functions:**
- `createOperationItem()`: Create new item
- `getOperationItems()`: Get items with filters
- `updateOperationItemStatus()`: Update status
- `assignOperationItem()`: Assign to user

### 2. Ingestion Pipelines (`lib/inbox/ingestion.ts`)

Five ingestion sources:

1. **Email Ingestion**: Parse inbound emails → OperationItems
   - Uses email ingestion rules for pattern matching
   - Auto-categorizes and prioritizes

2. **Webhook Ingestion**: External tools → OperationItems
   - Maps webhook events to categories
   - Verifies webhook secrets

3. **ExecutionOS Internal**: Blocked runs → OperationItems
   - Automatically creates items when runs are blocked
   - Links to original run

4. **Vendor Portal Detection**: Portal signals → OperationItems
   - Detects signals from connected portals
   - Infers category from signal type

5. **Manual Creation**: User creates "Handle this" items
   - Direct creation via UI
   - Auto-triaged on creation

### 3. Triage Engine (`lib/inbox/triage-engine.ts`)

Decides handler using:
- Policy Brain decision engine
- Guarantee ownership
- Risk level and confidence
- Amount thresholds

**Triage Decisions:**
- `system_auto`: System handles automatically
- `system_with_approval`: System handles but requires approval
- `human_operator`: Human operator handles
- `human_owner`: Owner handles (high risk)

**Key Functions:**
- `triageOperationItem()`: Triage a single item
- `autoTriageOperationItem()`: Auto-triage and update status

### 4. Execution Attachment (`lib/inbox/execution-attachment.ts`)

Links OperationItems to:
- **Runs**: When system executes
- **Proofs**: When resolved with proof
- **Guarantees**: When linked to guarantee

**Key Functions:**
- `attachRunToOperationItem()`: Link run to item
- `attachProofToOperationItem()`: Link proof to resolution
- `checkRunResolvesOperationItem()`: Auto-resolve when run completes
- `linkOperationItemToGuarantee()`: Link to guarantee

### 5. Guarantee Integration (`lib/inbox/guarantee-integration.ts`)

Guarantees maintain "no unresolved items":
- When item created → guarantee degrades
- When all items resolved → guarantee restores to active
- Guarantees become operational SLAs

**Key Functions:**
- `checkGuaranteeCompliance()`: Check all guarantees
- `checkItemAffectsGuarantees()`: Check on item creation
- `checkItemResolutionRestoresGuarantees()`: Check on resolution

### 6. Notifications (`lib/inbox/notifications.ts`)

Notification system:
- Notify when operational issue requires attention
- Daily digest: handled by system, handled by team, awaiting attention

**Key Functions:**
- `notifyOperationalIssue()`: Send notification
- `generateDailyDigest()`: Generate digest
- `sendDailyDigest()`: Send to org members

## Database Schema

### `operation_items`
Core entity with:
- Source, category, status, priority
- Assignment and handling info
- Links to runs, guarantees, proofs

### `operation_item_triage_log`
Tracks triage decisions:
- Decision made
- Reason and confidence
- Who triaged

### `operation_item_assignments`
Tracks assignment history:
- Who assigned
- When assigned/unassigned
- Reason

### `email_ingestion_rules`
Email pattern matching:
- Pattern type (subject, from, body)
- Category and priority mapping
- Auto-triage decision

### `webhook_ingestion_endpoints`
Webhook endpoints:
- Endpoint path and secret
- Category mapping
- Enabled status

## API Endpoints

### `/api/org/[id]/inbox`
Main inbox API:
- `GET`: Get items with filters (status, category, assignedTo, handledBy)
- `POST`: Create manual item

### `/api/org/[id]/inbox/email`
Email ingestion webhook:
- `POST`: Ingest email → OperationItem

### `/api/webhook/inbox/[endpoint]`
Webhook ingestion:
- `POST`: Ingest webhook → OperationItem

## Integration Points

### Policy Brain Integration
- Uses `makeDecision()` for triage
- Respects org policies and thresholds
- Routes based on risk and confidence

### Guarantee System Integration
- Guarantees maintain "no unresolved items"
- Items degrade guarantees when created
- Resolution restores guarantees

### Execution Engine Integration
- Blocked runs create OperationItems
- Completed runs resolve OperationItems
- Links items to runs and proofs

### Initiative Engine Integration
- System-handled items execute via initiative engine
- Silent execution for auto-handled items
- Proof generation on completion

## Workflow

1. **Ingestion**: Work arrives via email/webhook/internal/portal/manual
2. **Triage**: System decides handler (system vs human)
3. **Assignment**: If human, assign based on role and priority
4. **Execution**: If system, execute via initiative engine
5. **Resolution**: Attach proof and resolve item
6. **Guarantee Update**: Check if guarantee can be restored

## Queue Views

- **My Work**: Items assigned to current user
- **Team Work**: Items assigned to team members
- **System Handling**: Items being handled by system
- **Awaiting Attention**: Unassigned or waiting items

## Done When

A company can forward a billing email to ExecutionOS and it routes, resolves, or assigns correctly without explanation.
