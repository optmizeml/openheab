# Autonomous Coordination Layer (ACL)

## Overview

The Autonomous Coordination Layer (ACL) allows two independent organizations using ExecutionOS to pre-coordinate operational outcomes before execution occurs, without direct integrations, accounts, or shared credentials.

## Principles

- **Never controls external systems**: Only provides advisory signals
- **Never overrides user intent**: User can always proceed manually
- **Pre-execution coordination**: Signals provided before execution occurs
- **Advisory until firm**: Only advisory until finality >= firm
- **Prevents conflicts**: Through protocol awareness, not enforcement
- **No central locking**: No shared secrets, no cross-org authentication
- **Deterministic and cacheable**: Public endpoints, no PII

## Pre-Execution Intent Broadcast

### Public Endpoint

`GET /api/public/intent/[intentHash]`

Returns intent details without PII:
- `subject_type`
- `subject_fingerprint`
- `desired_state`
- `initiating_behavior_mode`
- `expires_at`
- `confidence_level`
- `coordination_preference` (observe | align | reserve)

### Intent Hash

`intentHash = sha256(orgFingerprint + subjectFingerprint + desiredState + timestamp_bucket)`

- `timestamp_bucket`: Rounded to 5-minute intervals
- Deterministic: Same inputs always produce same hash
- Expires automatically
- Cannot be revoked, only superseded

## Intent Advertisement Headers

When an organization prepares execution (plan generated but not executed), verification endpoints emit:

- `X-ExecutionOS-Intent`: `/api/public/intent/{intentHash}`
- `X-ExecutionOS-Coordination`: `advisory` | `alignable` | `reservable`
- `X-ExecutionOS-Conflict-Risk`: `low` | `medium` | `high`

## Conflict Detection Engine

Detects potential conflicts between active intents for the same subject.

### Conflict Levels

- `no_conflict`: No incompatible intents
- `possible_conflict`: Incompatible states detected, low-medium probability
- `likely_conflict`: High conflict probability based on network metrics

### Conflict Probability Factors

- Temporal accuracy (higher = lower conflict probability)
- Behavior mode difference (higher = higher conflict probability)
- Confidence levels (lower = higher conflict probability)
- Historical contradictions (higher = higher conflict probability)

## Coordination Recommendation

Verification endpoint adds `coordination_signal` to response body:

- `proceed`: No conflict detected
- `wait`: Possible conflict + high reliability counterparty
- `reverify`: Medium uncertainty
- `avoid`: Likely conflict

**No enforcement** — informational only. User can always proceed manually.

## Reservation Window

When `coordination_preference = reserve` and `behavior_mode >= rely`:

- Publishes reservation window with `valid_until`, `confidence`, `superseded_by`
- Other organizations seeing reservation:
  - Downgrade behavior to `assist`
  - Recommended delay before execution

**No blocking allowed** — advisory only.

## Sidecar Pre-Execution Awareness

Before executing a plan, sidecar checks coordination endpoint:

- If `coordination_signal = wait` or `avoid`:
  - Shows: "Another system may be updating this outcome."
  - User can continue manually

## Adaptive Scheduling

Plan engine enhancement:

- If `coordination_signal == wait`:
  - `recommendedDelayMs = predicted_finalization_window`
- If `avoid`:
  - Do not autopilot (user must proceed manually)

## Network Learning

Records coordination outcomes in `coordination_outcomes` table:

- `both_proceeded`: Both organizations proceeded
- `one_waited`: One organization waited
- `conflict_occurred`: Conflict was detected
- `synchronized`: Operations synchronized successfully

Used to improve conflict prediction weighting.

## API

### GET `/api/public/intent/[intentHash]`

Returns intent details (public, no auth).

**Response:**
```json
{
  "found": true,
  "intent_hash": "...",
  "organization_fingerprint": "...",
  "subject_type": "task",
  "subject_fingerprint": "fp-123",
  "desired_state": "completed",
  "initiating_behavior_mode": "assisted",
  "expires_at": "2024-01-01T12:30:00Z",
  "confidence_level": 0.8,
  "coordination_preference": "align",
  "created_at": "2024-01-01T12:00:00Z"
}
```

## Safety Constraints

- No central locking authority
- No shared secrets between orgs
- No PII exchange
- No cross-org authentication
- Deterministic and cacheable
- Backwards compatible with all existing verify endpoints
- Must function via public endpoints only
- Never blocks execution (advisory only)

## Done Condition

Two companies attempt to update the same operational subject independently.

Before execution:
- They receive coordination signals.
- Most conflicts never happen.
- No integrations were created.
- No accounts connected.

ExecutionOS becomes the operational coordination layer between organizations.
