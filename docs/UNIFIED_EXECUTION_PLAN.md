# Unified Execution Plan Pipeline

ExecutionOS finishes work via a single deterministic pipeline: **OperationalState → diff/reality → repair-orchestrator → plan-engine → router → chosen plane → closure blocks → proof propagation → receipts.**

## Overview

- **OperationalState** is the single source of truth (see [PROTOCOL_STATE_TRUTH_SOURCE.md](./PROTOCOL_STATE_TRUTH_SOURCE.md)). Only canonical or explicitly non-canonical state is returned to external parties.
- **Diff engine** (`lib/reality/diff-engine.ts`) compares observed state (from sidecar/runtime/connector) with OperationalState and produces `DiffResult`: status (aligned | drift | conflict | pending), `repairAllowed`, `recommendedRepairPlane`.
- **Repair orchestrator** (`lib/reality/repair-orchestrator.ts`) either:
  - Enqueues directly via `enqueueRepair()` (legacy path), or
  - Uses **plan-engine** + **router** via `enqueueRepairViaPlanEngine()` when drift is detected and repair is allowed.
- **Plan engine** (`lib/execution/plan/plan-engine.ts`) computes execution plane and steps from:
  - Current OperationalState
  - Optional ObservedState / DesiredEffect
  - Guardian mode (normal | degraded | unsafe | halted)
  - Available planes: connectionId (connectors), deviceId (sidecar), runtimeNodeAvailable (runtime_node)

## Plan Engine Rules

- **No execution when:** `assumed=true` OR `reliance=must_rely` OR `finality=irreversible` → `plane=none`.
- **Guardian:** `halted` or `unsafe` → `plane=none`. `degraded` → only non-destructive actions (e.g. comment, note, message, attach_reference).
- **Plane priority:** connectors (cloud) > sidecar (browser) > runtime_node (desktop). If none available → `plane=none` and `manualLoginRequired=true`.

## Router

- **`lib/execution/router.ts`** routes the plan to:
  - **Connectors:** `enqueueConnectorExecution()` → `connector_execution_queue` (cron processes).
  - **Sidecar / Runtime:** insert into `sidecar_plan_requests` with `idempotency_key` (runtime uses prefix `desktop|`).
- **Idempotency key:** `sha256(org|subjectType|subjectFingerprint|execution_event_id|action_key|plane)` (first 32 chars). Prevents duplicate enqueues.

## Closure Blocks and Proof

- Every execution plane must post the same **closureBlock.compact** with `verifyUrl` and `receipt_hash`.
- Sidecar overlay pastes the closure block into the correct UI field when allowed (comment, note, message).
- Runtime node does the same. No PII in closure blocks or receipts.

## Manual Login Required

- When `manualLoginRequired=true`, the system creates an INTERNAL_UI event/notification and shows it in the connectors UI. User can "Copy deep-link to resume" for manual steps.

## Files

| File | Purpose |
|------|--------|
| `lib/execution/plan/plan-engine.ts` | `computeExecutionPlan()`: input state + context → plane + steps |
| `lib/execution/router.ts` | `routeExecutionPlan()`: route to connector queue / sidecar_plan_requests with idempotency |
| `lib/reality/repair-orchestrator.ts` | `enqueueRepair()`, `enqueueRepairViaPlanEngine()` |
| `lib/reality/diff-engine.ts` | `diffObservedVsOperational()` |

## Tests

- `tests/execution/plan-engine.test.ts`: policy gates (assumed, must_rely, irreversible, guardian halted/unsafe), plane preference (connectors > sidecar > runtime_node), manualLoginRequired when no plane.
