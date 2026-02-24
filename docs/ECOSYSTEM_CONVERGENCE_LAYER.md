# ECOSYSTEM CONVERGENCE LAYER (ECL)

**Final Adoption Accelerant**

Forces ecosystem convergence through measurable operational economics. ExecutionOS automatically upgrades enforcement based on behavior, making non-adoption economically expensive without human sales effort.

---

## OBJECTIVE

ECL detects partner/system behavior automatically and upgrades enforcement:
- `advisory` → `blocking` → `gate` → `native_required` → `passive`

Makes non-adoption economically expensive while remaining privacy-safe, non-deceptive, and consent-respecting.

---

## SECTION 1 — Convergence Policy Engine

**File:** `lib/convergence/convergence-engine.ts`

**Function:** `computeConvergencePolicy(input) -> ConvergencePolicy`

**Deterministic function** - same inputs always produce same output.

**Key Rules:**
- Counterfactual execution when `must_rely` → `required=true`, `gateMode=true`, `fastPathDisabled=true`
- Bypassed ExecutionOS → upgrade to `enforce` or `native_required`
- Low compliance + high reliance → `native_required`
- Delivery failures → mark degraded, do NOT escalate
- Adversarial participation → increase verification classes, slow finality
- High compliance → upgrade to `native`

---

## SECTION 2 — Workflow Autopilot Upgrader

**File:** `lib/convergence/workflow-autopilot.ts`

**Function:** `applyConvergencePolicy()`

**Updates:**
- `verified_workflows` (default_required, default_gate_mode)
- `workflow_compliance_status` (authority_stage)
- `delegated_workflows` (execution_mode)
- `operational_preferences` (system_mode)

**Features:**
- Idempotent (reapplying same policy causes no writes)
- Records in `convergence_policy_history`
- Appends to evidence ledger (governance record)

**Cron:** `GET /api/cron/convergence-autopilot`
- Runs daily + on-demand
- Processes top N org/workflows by volume + violations

---

## SECTION 3 — Non-Adoption Interaction Tax

**Policy-driven friction** applied automatically:

**Penalties:**
- `verificationClassIncrease` → require extra independence class
- `settlementDelayBias` → keep firm longer before irreversible
- `fastPathDisabled` → never return `fast_path_allowed=true` (temporary, 14 days)

**Integration:**
- `lib/authority/authority-service.ts` - applies verification class increase
- `lib/iosl/settlement-engine.ts` - applies settlement delay bias
- `app/api/authority/check/route.ts` - disables fast path
- `app/api/delegate/status/[trackingId]/route.ts` - disables fast path

**Measurable, reversible, attributable** (logged via `protocol_metrics` and `operational_violations`).

---

## SECTION 4 — Public Compatibility Pressure

**Enhanced Endpoints:**

**`GET /api/reputation/:organizationId`**
- Added: `recommended_partner_mode`
- Added: `operational_drag_score`
- Added: `estimated_manual_review_minutes_saved_per_100_tx`

**`GET /api/compatibility/:organizationId`**
- Added: `operational_drag_score`
- Added: `recommended_partner_mode`

**Rules:**
- Must not reveal vendor names, amounts, or specific events
- Only aggregate metrics (counts/rates) and participation class

---

## SECTION 5 — Integration Collapse Contract

**Documentation:** `docs/INTEGRATION_COLLAPSE_CONTRACT.md`

**SDK Functions:** `lib/standard/sdk.ts`
- `getConvergencePolicy()` - Get policy for system/workflow
- `shouldBecomePassive(policy)` - Check if should become passive
- `shouldDeleteWorkflowLogic(policy)` - Check if should delete workflow code
- `requiredHeaders(policy)` - Get headers to include

**Header:** `X-ExecutionOS-Integration-Collapse: true|false`
- `true` when `authorityStage=native` OR `executionMode=native_required` OR `systemModeTarget=passive`

---

## SECTION 6 — Native Mode Hard Switch

**When `executionMode = native_required`:**
- Pre-check/check endpoints return `decision=deny` for local execution attempts
- `reason_code = NATIVE_REQUIRED`
- Include `next_step`: use delegation endpoint OR become passive mirror system

**Violations:**
- `noncompliant_native_required` violation type
- Escalation ladder: `warning` → `gate_mode` → `blocked` → `native_required` → `passive_required`

**Implemented in:**
- `app/api/authority/pre-check/route.ts`
- `app/api/authority/check/route.ts`

---

## SECTION 7 — Counterparty Enrollment Pack

**Auto-Issuance Threshold:**
- Both `participation_class >= connected`
- Irreversible settlements >= 10
- Contradiction rate < 1%

**Endpoint:** `GET /api/enrollment-pack?org=&counterparty=`

**Includes:**
- Required workflows list
- Recommended gate mode usage
- SSE subscription sample
- Replay bootstrap instructions
- Record linking instructions

**Storage:** `enrollment_packs` table

---

## SECTION 8 — Guardian Integration

**New Check:** `checkConvergenceIntegrity()`

**Rule:**
- If autopilot upgraded workflows but compliance did not improve in 14 days:
  - Mark as "adversarial drift"
  - Force `gateMode` + disable fast path
  - Emit protocol integrity report warning

**Severity:** `critical` (not fatal)

---

## SECTION 9 — Tests

**File:** `tests/convergence/ecl.test.ts`

**Coverage:**
1. ✅ Counterfactual execution => immediate gate + required
2. ✅ Low compliance + must_rely volume => native_required
3. ✅ Transport failures do NOT trigger punitive escalation
4. ✅ Adversarial => verification classes increase + finality slows
5. ✅ Integration collapse header correctness
6. ✅ Native_required denies local execution attempts
7. ✅ Enrollment pack issuance threshold works
8. ✅ High compliance upgrades to native

---

## DEFINITION OF DONE

✅ **ExecutionOS automatically upgrades enforcement** based on measurable behavior  
✅ **Integrators feel it is cheaper** to delete code and become passive mirror systems  
✅ **Partner selection shifts** toward native/connected organizations  
✅ **Non-adoption introduces friction** (tax), while adoption removes it  
✅ **No privacy violations**; no credential storage; all actions remain within existing trust/undo/policy contracts

**ExecutionOS becomes the default operational coordination layer not by marketing, but because operating outside it becomes inefficient.**

---

## WHAT THIS ACHIEVES

**ExecutionOS feels like:**

> "I don't integrate it.  
> I stop doing work because it exists."

**The product becomes "absence of operations":**
- No more polling
- No more reconciliation jobs
- No more "did it happen?"
- No more duplicate workflows across tools

**It deletes operational effort, not adds features.**

---

## IMPLEMENTATION STATUS

✅ **All sections implemented:**
- Convergence Policy Engine
- Workflow Autopilot Upgrader
- Non-Adoption Interaction Tax
- Public Compatibility Pressure
- Integration Collapse Contract
- Native Mode Hard Switch
- Counterparty Enrollment Pack
- Guardian Integration
- Comprehensive Tests

**ECL is complete.**
