# EXECUTIONOS — COLLECTIVE INTELLIGENCE ENGINE

## Overview

The Collective Intelligence Engine enables ExecutionOS to learn from all organizations without storing customer data. The system evolves from per-organization learning to cross-organization intelligence, preventing problems organizations have never experienced based on ecosystem behavior.

## Core Principles

1. **Privacy First**: No merchant names, amounts, or user identifiers
2. **Pattern Learning**: Learn behavior patterns, not customer data
3. **Early Warning**: Warn organizations before events occur
4. **Preemptive Action**: Prepare environment before friction occurs
5. **Confidence Learning**: Improve accuracy through outcome tracking

## Components

### 1. GlobalSignal Model (`lib/collective/global-signal.ts`)

Anonymized signals from all organizations:
- `signalType`: historical_operation_item, guarantee_degradation, billing_cycle, etc.
- `category`: billing, refund, support, renewal, invoice
- `vendorFingerprint`: Hashed canonical domain category (no actual domains)
- `timingPattern`: Behavioral timing patterns
- `impactLevel`: low, medium, high, critical
- `occurrences`: How many times seen

**Key Functions:**
- `createVendorFingerprint()`: Hash domain to category
- `contributeSignal()`: Contribute anonymized signal
- `sanitizeMetadata()`: Remove PII from metadata
- `getMatchingSignals()`: Get signals matching criteria

### 2. Pattern Aggregation (`lib/collective/pattern-aggregation.ts`)

Aggregates signals into global patterns:
- **Renewal after refund failure**: Same vendor, refund followed by renewal
- **Invoice missing after vendor change**: Vendor change → missing invoice
- **Price increase after month 6**: Subscription price increase at 6 months
- **Payment retry after silence**: Silence anomaly → payment retry

**Key Functions:**
- `aggregatePatterns()`: Main aggregation function
- `detectRenewalAfterRefundPattern()`: Detect renewal pattern
- `upsertPattern()`: Create or update pattern
- `getMatchingPatterns()`: Get patterns matching conditions

### 3. Early Warning Engine (`lib/collective/early-warning.ts`)

Generates warnings before predicted events:
- Matches organization state to global patterns
- Creates early warnings with likelihood and expected time
- Provides recommended preparation

**Key Functions:**
- `generateEarlyWarnings()`: Generate warnings for org
- `getOrganizationStateForMatching()`: Get anonymized org state
- `getActiveEarlyWarnings()`: Get active warnings

### 4. Preemptive Strategies (`lib/collective/preemptive-strategies.ts`)

Prepares environment before event:
- `request_invoice_early`: Get invoice before deadline
- `confirm_billing_contact`: Verify billing info
- `adjust_renewal_timing`: Optimize renewal timing
- `enforce_approval_rule`: Auto-enforce policies
- `pre_authorize_payment`: Pre-authorize payment method

**Key Functions:**
- `getStrategiesForPattern()`: Get strategies for pattern
- `executePreemptiveStrategies()`: Execute strategies
- `initializeDefaultStrategies()`: Create default strategies

### 5. Confidence Learning (`lib/collective/confidence-learning.ts`)

Tracks outcomes and updates reliability:
- `prevented`: Event was prevented
- `occurred`: Event occurred
- `false_positive`: Prediction was wrong

**Key Functions:**
- `recordPatternOutcome()`: Record outcome
- `updatePatternReliability()`: Update pattern reliability
- `verifyEarlyWarnings()`: Verify warnings after expected time

### 6. Privacy Enforcement (`lib/collective/privacy-enforcement.ts`)

Enforces privacy guarantees:
- Validates data before storage
- Sanitizes metadata
- Blocks forbidden keywords
- Database triggers enforce privacy

**Key Functions:**
- `validatePrivacy()`: Validate data
- `sanitizeForGlobalStorage()`: Sanitize before storage

### 7. User Experience (`components/collective/early-warning-card.tsx`)

Shows warnings without comparisons:
- "We prepared for a situation that commonly causes interruptions"
- No mention of other companies
- No analytics dashboards
- Only actionable preparation

## Database Schema

### `global_signals`
Anonymized signals:
- Signal type, category, vendor fingerprint
- Timing patterns, impact level
- Occurrences, confidence
- Privacy-enforced metadata

### `global_patterns`
Aggregated patterns:
- Trigger conditions
- Predicted outcome
- Probability, reliability score
- Average lead time

### `early_warnings`
Warnings for organizations:
- Pattern ID, likelihood
- Expected time, recommended preparation
- Status (active, prepared, occurred, prevented, false_positive)

### `preemptive_strategies`
Strategies to prevent events:
- Strategy type, description
- Effectiveness score
- Usage and success counts

### `pattern_outcomes`
Outcome tracking:
- Outcome type
- Privacy: organization_id nullable
- Used for reliability updates

### Privacy Triggers
Database triggers enforce:
- No merchant names
- No amounts
- No user identifiers
- Only behavioral metadata

## API Endpoints

### `/api/org/[id]/collective/warnings`
Early warnings API:
- `GET`: Get active warnings
- `POST`: Prepare warning or record outcome

### `/api/cron/collective-intelligence`
CRON job:
- Aggregate patterns
- Generate early warnings
- Process confidence learning
- Contribute anonymized signals

## Integration Points

### Signal Contribution Integration
- Contributes signals from operation items (anonymized)
- Contributes from predicted events (anonymized)
- Uses vendor fingerprints, not domains

### Early Warning Integration
- Feeds into preventive operations brain
- Triggers preemptive strategies
- Links to guarantee system

### Confidence Learning Integration
- Tracks outcomes automatically
- Updates pattern reliability
- Improves forecast accuracy

## Privacy Guarantees

1. **No Merchant Names**: Only vendor fingerprints (hashed categories)
2. **No Amounts**: No dollar amounts stored
3. **No User Identifiers**: No user IDs or emails
4. **Only Behavioral Metadata**: Timing patterns, categories, impact levels
5. **Database Enforcement**: Triggers block unsafe writes
6. **Validation**: Pre-storage validation checks

## Workflow

1. **Signal Contribution**: Organizations contribute anonymized signals
2. **Pattern Aggregation**: System aggregates signals into patterns
3. **Early Warning**: System generates warnings for matching orgs
4. **Preemptive Action**: System prepares environment
5. **Outcome Tracking**: System tracks outcomes
6. **Reliability Update**: System updates pattern reliability

## Example Flow

1. **Signal**: Multiple orgs experience renewal after refund failure
2. **Pattern**: System detects pattern: "renewal_after_refund_failure"
3. **Warning**: New org matches pattern → early warning generated
4. **Preparation**: System executes "confirm_billing_contact" strategy
5. **Outcome**: Event prevented → pattern reliability increases
6. **Result**: Future orgs benefit from improved pattern accuracy

## Done When

ExecutionOS prevents problems the organization has never experienced based on ecosystem behavior rather than its own history.
