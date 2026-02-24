# EXECUTIONOS — ECONOMIC CONTROL ENGINE

## Overview

The Economic Control Engine continuously shapes the company's operational and financial state. ExecutionOS transitions from preventing events to controlling trajectories, optimizing ongoing outcomes rather than single actions.

## Core Principles

1. **Trajectory Control**: Optimize ongoing outcomes, not single actions
2. **State-Based**: Track organizational state through daily snapshots
3. **Forecast-Driven**: Use trajectory forecasts to guide adjustments
4. **Objective-Oriented**: System always acts toward defined objectives
5. **Gradual Execution**: Adjustments executed gradually, never sudden large changes

## Components

### 1. OrgStateSnapshot (`lib/economic/state-snapshot.ts`)

Daily snapshots of organizational state:
- `subscriptionSpend`: Current subscription spending
- `recurringCommitments`: Active responsibilities/guarantees
- `vendorCount`: Connected vendors
- `operationalLoad`: Active operation items
- `predictedLoad7d`: Predicted load in 7 days
- `predictedSpend30d`: Predicted spend in 30 days
- `riskScore`: 0-1 risk level
- `efficiencyScore`: 0-1 efficiency level

**Key Functions:**
- `generateStateSnapshot()`: Create daily snapshot
- `getLatestStateSnapshot()`: Get most recent snapshot
- `getStateTrend()`: Calculate trends over time

### 2. Trajectory Forecasting (`lib/economic/trajectory-forecast.ts`)

Forecasts future organizational state:
- `expectedSpend`: Forecasted spending
- `expectedIncidents`: Forecasted incidents
- `expectedManualWork`: Forecasted manual work
- `confidence`: Forecast confidence (0-1)

**Key Functions:**
- `generateTrajectoryForecast()`: Generate forecast for horizon
- `getLatestForecast()`: Get current forecast
- Uses historical patterns, predicted events, vendor behavior

### 3. Control Objectives (`lib/economic/control-objectives.ts`)

System objectives for optimization:

**Minimize:**
- `unexpected_spend`: Unexpected spending
- `unresolved_operations`: Unresolved operation items
- `manual_workload`: Manual work required

**Maximize:**
- `guarantee_stability`: Guarantee stability percentage
- `prevention_rate`: Prevention success rate
- `predictability`: Predictability score

**Key Functions:**
- `initializeControlObjectives()`: Create default objectives
- `getControlObjectives()`: Get objectives
- `calculateCurrentMetrics()`: Calculate current metric values
- `updateObjectiveCurrentValues()`: Update current values

### 4. Continuous Adjustment Engine (`lib/economic/adjustment-engine.ts`)

Generates and executes adjustment plans:

**Action Types:**
- `downgrade_service`: Downgrade unused services
- `consolidate_vendor`: Consolidate vendors
- `pre_negotiate_renewal`: Pre-negotiate renewals
- `change_payment_timing`: Optimize payment timing
- `request_invoice_batching`: Request invoice batching
- `enforce_policy_auto`: Enforce policies automatically
- `cancel_unused`: Cancel unused subscriptions
- `optimize_subscription`: Optimize subscription plans

**Key Functions:**
- `generateAdjustmentPlan()`: Generate plan based on objectives
- `executeAdjustmentPlan()`: Execute plan gradually
- `executeAdjustmentAction()`: Execute individual action

### 5. Authority Rules (`lib/economic/authority-rules.ts`)

Economic authority levels:
- `observe_only`: Only observe, no actions
- `recommend`: Recommend actions, require approval
- `gradual_auto`: Auto-execute gradual adjustments
- `full_control`: Full automatic control

**Key Functions:**
- `checkEconomicAuthority()`: Check authority level
- `setEconomicAuthority()`: Set authority level

### 6. Stability Loop (`lib/economic/stability-loop.ts`)

Measures actual vs forecast and recalibrates:
- Records forecast accuracy
- Calculates divergence
- Recalibrates model if divergence > threshold

**Key Functions:**
- `measureForecastAccuracy()`: Measure accuracy
- `checkRecalibrationNeeded()`: Check if recalibration needed
- `recalibrateForecastModel()`: Recalibrate model
- `processStabilityLoop()`: Process full loop

### 7. User Experience (`lib/economic/user-experience.ts`)

Shows state changes, not actions:
- "Your operations are stabilizing"
- "Projected spend reduced by 14%"
- "Operational interruptions trending to zero"

**Key Functions:**
- `generateStateMessage()`: Generate user-facing message
- `getEconomicDashboard()`: Get full dashboard data

## Database Schema

### `org_state_snapshots`
Daily snapshots:
- Subscription spend, commitments, vendors
- Operational load, predicted load/spend
- Risk and efficiency scores

### `trajectory_forecasts`
Forecasts:
- Horizon (7d, 30d, 90d)
- Expected spend, incidents, manual work
- Confidence, valid until

### `control_objectives`
System objectives:
- Objective type (minimize/maximize)
- Metric name, target value, current value
- Priority, enabled status

### `adjustment_plans`
Adjustment plans:
- Target metric, reason
- Expected/actual impact
- Status, execution dates

### `adjustment_actions`
Individual actions:
- Action type, description
- Target vendor/domain
- Expected/actual savings
- Execution status

### `forecast_accuracy`
Forecast accuracy tracking:
- Forecasted vs actual values
- Divergence percentage

### `user_policies.economic_authority`
New column for economic authority level

## API Endpoints

### `/api/org/[id]/economic`
Main economic API:
- `GET`: Get economic dashboard
- `POST`: Generate snapshot, forecast, plan, set authority

### `/api/cron/economic-control`
Daily CRON job:
- Generate snapshots
- Generate forecasts
- Update objectives
- Generate and execute plans
- Process stability loop

## Integration Points

### State Snapshot Integration
- Uses value ledger for spend
- Uses responsibilities for commitments
- Uses operation items for load
- Uses predicted events for predictions

### Forecast Integration
- Uses historical snapshots for trends
- Uses predicted events for incidents
- Uses historical accuracy for confidence

### Adjustment Integration
- Uses execution engine for action execution
- Respects economic authority
- Links to guarantees and objectives

### Stability Loop Integration
- Measures forecast accuracy automatically
- Recalibrates model when needed
- Improves forecast confidence over time

## Workflow

1. **Daily Snapshot**: Generate state snapshot
2. **Forecast**: Generate trajectory forecasts
3. **Objectives**: Update current metric values
4. **Plan Generation**: Generate adjustment plan if needed
5. **Execution**: Execute plan gradually (if authorized)
6. **Stability**: Measure accuracy and recalibrate

## Example Flow

1. **Snapshot**: Daily snapshot shows spend increasing
2. **Forecast**: Forecast predicts 20% increase in 30 days
3. **Objective**: Minimize unexpected_spend objective triggered
4. **Plan**: Generate plan to cancel unused subscriptions
5. **Execution**: Execute actions gradually (one per day)
6. **Result**: Spend trend reverses, forecast accuracy improves

## Done When

The organization's spend and operational noise trends downward without the user asking for specific actions.
