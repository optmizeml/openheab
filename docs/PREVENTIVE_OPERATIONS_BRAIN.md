# EXECUTIONOS — PREVENTIVE OPERATIONS BRAIN

## Overview

The Preventive Operations Brain anticipates future operational issues and acts before an OperationItem is ever created. ExecutionOS controls the future operational state rather than reacting to events.

## Core Principles

1. **Predictive**: Anticipates future issues before they occur
2. **Preventive**: Takes action to prevent predicted events
3. **Authority-Based**: Respects user preventive authority settings
4. **Feedback-Driven**: Learns from outcomes to improve predictions
5. **Guarantee Integration**: Strengthens guarantees through prevention

## Components

### 1. PredictedEvent Model (`lib/preventive/predicted-event.ts`)

Represents work that does not exist yet:
- `category`: billing, renewal, invoice, access, vendor, compliance, account
- `expectedOccurrenceAt`: When the event would occur
- `expectedImpact`: Human-readable description
- `confidence`: 0-1 prediction confidence
- `preventionPossible`: Whether prevention is possible
- `status`: watching, intervening, prevented, became_real, false_positive

**Key Functions:**
- `createPredictedEvent()`: Create new prediction
- `getPredictedEvents()`: Get predictions with filters
- `updatePredictedEventStatus()`: Update status

### 2. Signal Detection Engine (`lib/preventive/signal-detection.ts`)

Combines multiple signal sources:
- **Historical OperationItems**: Detect recurring patterns
- **Guarantee Degradation**: Patterns in guarantee failures
- **Billing Cycles**: Regular invoice patterns
- **Vendor Patterns**: Vendor-specific behavior
- **Trial Expirations**: Upcoming trial ends
- **Silence Anomalies**: Missing expected invoices

**Key Functions:**
- `detectSignalsAndPredict()`: Main detection function
- `detectHistoricalPatterns()`: Find recurring operation items
- `detectBillingCycles()`: Detect invoice cycles
- `detectTrialExpirations()`: Find upcoming trials

### 3. Intervention Engine (`lib/preventive/intervention-engine.ts`)

Takes preventive actions:
- `pre_cancel_renewal`: Cancel before auto-renewal
- `request_invoice_early`: Get invoice before due
- `re_authorize_payment`: Fix payment method issues
- `confirm_account_status`: Verify account health
- `ask_vendor_clarification`: Clarify before issues
- `pre_escalate_support`: Escalate proactively

**Key Functions:**
- `shouldIntervene()`: Check if intervention needed
- `determinePreventiveAction()`: Choose action type
- `executePreventiveAction()`: Execute action
- `processPredictedEvents()`: Process all events

### 4. Authority Rules (`lib/preventive/authority-rules.ts`)

Integrates with Policy Brain:
- `never_intervene`: Never take preventive action
- `ask_first`: Always ask before intervening
- `safe_interventions_auto`: Auto-intervene for safe actions
- `full_prevention_auto`: Full automatic prevention

**Key Functions:**
- `checkPreventiveAuthority()`: Check authority for category
- `setPreventiveAuthority()`: Set authority level

### 5. Guarantee Upgrade (`lib/preventive/guarantee-upgrade.ts`)

Guarantees evolve from "fix problems" to "problem will not occur":
- Tracks `prevented_count` on guarantees
- Upgrades description when prevention succeeds
- Strengthens confidence with successful prevention

**Key Functions:**
- `recordPreventedEvent()`: Record prevention
- `checkGuaranteeUpgrade()`: Check if upgrade needed
- `upgradeGuaranteeDescription()`: Transform language

### 6. Narrative Change (`lib/preventive/narrative.ts`)

Messaging transformation:
- Instead of: "We handled this"
- Show: "This would have happened tomorrow. It won't anymore."

**Key Functions:**
- `generatePreventionNarrative()`: Generate message
- `addPreventionToFeed()`: Add to initiative feed
- `generatePreventionSummary()`: Daily summary

### 7. Feedback Loop (`lib/preventive/feedback-loop.ts`)

Tracks outcomes and adjusts:
- `prevented`: Event was prevented
- `false_positive`: Prediction was wrong
- `unavoidable`: Couldn't prevent despite prediction
- `became_real`: Event occurred anyway

**Key Functions:**
- `recordPreventiveOutcome()`: Record outcome
- `verifyPrevention()`: Verify if event was prevented
- `processFeedbackLoop()`: Process all feedback

## Database Schema

### `predicted_events`
Future operational issues:
- Category, expected occurrence, impact
- Confidence, prevention possible
- Status, intervention action
- Links to operation items if became real

### `predictive_signals`
Signals that contribute to predictions:
- Signal type, domain, category
- Risk score, signal data
- Detected timestamp

### `preventive_actions`
Actions taken to prevent:
- Action type, description
- Execution run ID
- Outcome (prevented, failed, partial)

### `preventive_outcomes`
Feedback on predictions:
- Outcome type
- Confidence adjustment
- Details

### `user_policies.preventive_authority`
New column for preventive authority level

### `guarantees.prevented_count`
New column tracking prevented events

## API Endpoints

### `/api/org/[id]/preventive`
Main preventive API:
- `GET`: Get predicted events
- `POST`: Detect signals, process events, set authority

### `/api/cron/preventive-operations`
CRON job:
- Detects signals
- Predicts events
- Intervenes when appropriate
- Processes feedback loop

## Integration Points

### Signal Detection Integration
- Uses historical OperationItems
- Analyzes guarantee degradation
- Detects billing cycles
- Monitors trial expirations

### Intervention Integration
- Uses Initiative Engine for execution
- Respects preventive authority
- Links to guarantees
- Records outcomes

### Guarantee Integration
- Guarantees track prevented count
- Prevention strengthens guarantees
- Language evolves to prevention

### Feedback Integration
- Tracks outcomes automatically
- Adjusts confidence models
- Improves future predictions

## Workflow

1. **Signal Detection**: Collect signals from various sources
2. **Prediction**: Generate PredictedEvents from aggregated signals
3. **Authority Check**: Verify preventive authority allows intervention
4. **Intervention**: Execute preventive action if authorized
5. **Verification**: Check if event was prevented after expected date
6. **Feedback**: Record outcome and adjust confidence
7. **Guarantee Update**: Strengthen guarantees based on prevention

## Example Flow

1. **Signal**: Historical pattern shows monthly billing issue
2. **Prediction**: "Billing issue will occur in 5 days"
3. **Authority**: User has `safe_interventions_auto`
4. **Intervention**: System pre-authorizes payment method
5. **Verification**: No operation item created after expected date
6. **Feedback**: Record as "prevented", increase confidence
7. **Guarantee**: Increment prevented_count, strengthen guarantee

## Done When

A renewal never appears in the inbox because ExecutionOS handled it before it existed.
