# EXECUTIONOS — GUARANTEE SYSTEM (TEMPORAL OWNERSHIP LAYER)

## Overview

The Guarantee System enables ExecutionOS to maintain permanent user outcomes over time, not just actions or responsibilities. A Guarantee is a standing promise continuously upheld.

## Core Principles

1. **Permanent Outcomes**: Guarantees maintain outcomes over time, not just execute actions
2. **Self-Healing**: Guarantees automatically detect threats and repair
3. **Dependency Awareness**: Guarantees track dependencies and degrade if dependencies weaken
4. **Trust Transition**: System suggests stronger guarantees after repeated success
5. **Assurance View**: Users check coverage areas, not individual tasks

## Components

### 1. Guarantee Model (`lib/guarantee/guarantee-model.ts`)

Core guarantee entity with:
- `type`: subscription_protection, invoice_collection, refund_follow_up, etc.
- `description`: Human-readable promise
- `scope`: What the guarantee covers
- `confidence`: 0-1 confidence level
- `status`: active, watching, degraded, broken
- `lastMaintainedAt`: Last maintenance check
- `nextCheckAt`: Next scheduled check

**Key Functions:**
- `createGuarantee()`: Create a new guarantee
- `getUserGuarantees()`: Get all guarantees for a user
- `updateGuaranteeStatus()`: Update guarantee status
- `updateGuaranteeConfidence()`: Update confidence level

### 2. Guarantee Compiler (`lib/guarantee/guarantee-compiler.ts`)

Translates user intent and behavior into guarantees from:
- **Repeated Actions**: 3+ executions of same type → suggest guarantee
- **Learned Patterns**: High-confidence patterns → suggest guarantee
- **Created Guards**: Multiple guards → suggest guarantee
- **Risk Signals**: High-risk signals → suggest guarantee

**Key Functions:**
- `compileGuaranteesFromBehavior()`: Compile suggestions from behavior
- `storeGuaranteeSuggestions()`: Store suggestions for user review
- `acceptGuaranteeSuggestion()`: Accept suggestion and create guarantee

### 3. Maintenance Engine (`lib/guarantee/maintenance-engine.ts`)

Continuously monitors and repairs guarantees:
- Detects threats based on guarantee type
- Attempts automatic repair via initiative engine
- Spawns responsibilities if repair fails
- Escalates if cannot handle automatically
- Updates status based on health

**Key Functions:**
- `maintainGuarantee()`: Maintain a single guarantee
- `detectThreats()`: Detect threats to a guarantee
- `attemptRepair()`: Attempt automatic repair
- `maintainAllGuarantees()`: Maintain all guarantees for a user

### 4. Dependency Graph (`lib/guarantee/dependency-graph.ts`)

Tracks dependencies and their health:
- **Connections**: Required connectors (Gmail, Calendar, etc.)
- **Policies**: User policies that enable guarantees
- **Coverage**: Coverage surfaces that support guarantees
- **Responsibilities**: Guards that support guarantees

**Key Functions:**
- `checkDependencies()`: Check health of all dependencies
- `addDependency()`: Add a dependency to a guarantee
- `discoverDependencies()`: Auto-discover dependencies

### 5. Trust Transition (`lib/guarantee/trust-transition.ts`)

Suggests stronger guarantees after repeated success:
- Monitors guarantee success rate
- Suggests upgrades when confidence ≥ 0.8 and success rate ≥ 80%
- Creates stronger guarantees on acceptance

**Key Functions:**
- `checkTrustTransition()`: Check if user is ready for stronger guarantees
- `acceptGuaranteeUpgrade()`: Accept upgrade and create stronger guarantee

### 6. Assurance View (`components/guarantee/assurance-view.tsx`)

UI component replacing activity view:
- Shows protected areas
- Displays guarantee status
- No task language - only coverage areas

## Database Schema

### `guarantees`
Stores guarantees with:
- `type`: subscription_protection, invoice_collection, etc.
- `description`: Human-readable promise
- `scope`: Coverage scope
- `confidence`: 0-1
- `status`: active, watching, degraded, broken
- `last_maintained_at`: Last check time
- `next_check_at`: Next scheduled check

### `guarantee_dependencies`
Tracks dependencies:
- `dependency_type`: connection, policy, coverage, responsibility
- `dependency_id`: Reference to dependency
- `required`: Whether dependency is required
- `status`: healthy, weak, broken

### `guarantee_maintenance_log`
Logs maintenance actions:
- `action_type`: detected_threat, repaired, spawned_responsibility, escalated, status_changed
- `description`: What happened
- `previous_status` / `new_status`: Status transitions

### `guarantee_suggestions`
Stores system-suggested guarantees:
- `source`: repeated_actions, learned_pattern, risk_signal, guard_created
- `reason`: Why suggested
- `status`: pending, accepted, dismissed

## API Endpoints

### `GET /api/guarantees`
Get all guarantees for current user

### `POST /api/guarantees`
Create a new guarantee

### `GET /api/guarantees/suggestions`
Get guarantee suggestions
- Query params: `status` (default: pending)

### `POST /api/guarantees/suggestions`
Process suggestions
- Body: `{ action: 'compile' | 'accept' | 'dismiss', suggestionId?: string }`

### `GET /api/cron/guarantee-maintenance`
CRON job for maintenance
- Requires: `Authorization: Bearer ${CRON_SECRET}`

## UI Components

### `AssuranceView` (`components/guarantee/assurance-view.tsx`)
Displays:
- Protected areas summary
- Guarantee cards with status
- No task language - only coverage

**Usage:**
```tsx
<AssuranceView userId={userId} />
```

## Integration Points

### Initiative Engine Integration
- Maintenance engine uses initiative engine for automatic repair
- Detects threats via obligation candidates
- Executes repairs via silent execution

### Policy Brain Integration
- Guarantees depend on user policies
- Policy changes affect guarantee health
- Guarantees respect policy decisions

### Pattern Learning Integration
- Compiler uses learned patterns to suggest guarantees
- High-confidence patterns → guarantee suggestions
- Pattern success increases guarantee confidence

## CRON Schedule

The Guarantee Maintenance CRON runs periodically:
1. Maintain all guarantees (detect threats, repair, escalate)
2. Compile new guarantee suggestions from behavior
3. Check trust transition (suggest upgrades)

## Guarantee States

1. **active**: Everything maintained, no threats
2. **watching**: Monitoring for risks, no immediate threats
3. **degraded**: Needs attention, threats detected but not critical
4. **broken**: Cannot uphold, critical dependency failed

## Example Flow

1. **Detection**: User cancels 3 trials → compiler suggests "trial_management" guarantee
2. **Acceptance**: User accepts → guarantee created
3. **Maintenance**: System detects trial ending → attempts automatic cancellation
4. **Success**: Cancellation succeeds → guarantee remains active, confidence increases
5. **Upgrade**: After 10 successful cancellations → system suggests "subscription_protection" upgrade
6. **Trust Transition**: User accepts upgrade → stronger guarantee created

## Done When

User stops checking individual actions and instead checks whether life areas are covered.
