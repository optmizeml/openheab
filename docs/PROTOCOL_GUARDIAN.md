# PROTOCOL GUARDIAN

**Self-auditing subsystem that continuously proves ExecutionOS behaves as a coordination protocol.**

The Protocol Guardian has authority **ABOVE** normal business logic. If it detects a protocol breach, the platform **MUST** automatically downgrade or halt behavior. Not warn. Not log. Not ignore.

This is infrastructure safety enforcement.

---

## OBJECTIVE

Create a subsystem that continuously verifies the ExecutionOS Constitution invariants across the entire database and runtime behavior.

**Runs in three contexts:**
1. **Pre-deployment gate** (blocking)
2. **Scheduled audit cron** (hourly)
3. **Post-migration verification** (blocking)

If violations exist → return a failure state that disables authority endpoints.

---

## SYSTEM MODES

The Guardian operates in four modes:

- **normal**: All checks pass. Full protocol functionality enabled.
- **degraded**: Multiple warnings detected. Reliance guarantees reduced.
- **unsafe**: Critical violations detected. Fast path and assumptions disabled.
- **halted**: Fatal violations detected. Authority endpoints return 503.

**Mode transitions:**
- Any `fatal` violation → `halted`
- Any `critical` violation → `unsafe`
- `warning` count > threshold → `degraded`
- All checks pass → `normal`

---

## REQUIRED GUARDIAN CHECKS

### CHECK 1 — Reality Consistency

**Goal:** No canonical subject can have conflicting truths.

**Detect:** Same `subject_type + subject_fingerprint` WHERE `canonical = true` AND overlapping time window AND different state values.

**Severity:** `fatal`

**Action:** Set `system_protocol_mode = halted`

---

### CHECK 2 — Finality Monotonicity

**Goal:** Settlement finality must only increase: `soft → firm → irreversible`

**Detect:** Scan `settlement_records` history for downgrades.

**Severity:** `fatal`

**Action:** Set `system_protocol_mode = halted`

---

### CHECK 3 — Canonical Origin Requirement

**Goal:** All shared or multi-party states must have `execution_event_id`.

**Tables verified:**
- `settlements` (firm+ finality)
- `derived_states` (canonical = true)

**Severity:** `critical`

**Action:** Downgrade affected state to provisional

---

### CHECK 4 — Verification Independence

**Goal:** All irreversible finality must have ≥2 independent verification classes.

**Detect:** Check `verification_reports` for irreversible settlements.

**Severity:** `critical`

**Action:** Remove reliance eligibility

---

### CHECK 5 — Assumption Liability Guarantee

**Goal:** If `assumed_state = true`, one MUST exist: coverage, remediation binding, liability binding.

**Detect:** Check `derived_states` and `execution_events` with `assumed_state = true` or `irreversible` finality.

**Severity:** `fatal`

**Action:** Disable assumptions globally

---

### CHECK 6 — Reliance Safety

**Goal:** `must_rely` events cannot later contradict.

**Detect:** Find `execution_events` where `reliance_level = must_rely` AND authoritative state later becomes invalid.

**Severity:** `fatal`

**Action:** Force unsafe mode

---

### CHECK 7 — Derived State Consistency

**Goal:** Derived states must match authoritative state.

**Detect:** Compare `derived_states.derived_state` with `authoritative_states.state`.

**Severity:** `critical`

**Action:** Trigger divergence resolution automatically

---

### CHECK 8 — Ledger Immutability

**Goal:** Verify evidence ledger chain integrity.

**Detect:** Run `verifyLedgerChain()` on recent entries. Check for hash mismatch or signature invalid.

**Severity:** `fatal`

**Action:** System halted immediately

---

## PLATFORM ENFORCEMENT

### Middleware

All authority endpoints (`/api/authority/pre-check`, `/api/authority/check`, `/api/authority/authorize`, `/api/delegate/execute`) check protocol mode before processing:

**If `mode == halted`:**
- Return `503 Service Unavailable`
- Header: `X-ExecutionOS-Protocol-Status: halted`
- Body: Error message with reason

**If `mode == unsafe`:**
- Disable `fast_path_allowed`
- Disable `assumed_state`
- Downgrade `must_rely` → `safe_to_rely`

**If `mode == degraded`:**
- Remove reliance guarantees
- Reduce confidence by 10%

---

## CRON ENDPOINT

**GET `/api/cron/protocol-guardian`**

Runs `runFullGuardianAudit('cron')`:
- Executes all 8 checks
- Stores report in `protocol_integrity_reports`
- Updates `system_protocol_mode`

**Authentication:** Requires `Authorization: Bearer ${CRON_SECRET}` header.

---

## PRE-DEPLOY HOOK

**Script:** `scripts/guardian-predeploy.ts`

Runs guardian audit before deployment:
- Executes `runFullGuardianAudit('deploy')`
- If `status != healthy`: `exit 1` (blocks deployment)
- If `status == healthy`: `exit 0` (allows deployment)

**Usage:**
```bash
tsx scripts/guardian-predeploy.ts
```

---

## REPORT FORMAT

**ProtocolIntegrityReport JSON:**

```json
{
  "status": "healthy" | "degraded" | "unsafe" | "halted",
  "summary": {
    "fatal": 0,
    "critical": 0,
    "warning": 0,
    "info": 8
  },
  "checks": [
    {
      "name": "reality_consistency",
      "result": "pass" | "fail",
      "severity": "info" | "warning" | "critical" | "fatal",
      "affected_entities": [
        {
          "type": "execution_event",
          "id": "...",
          "description": "..."
        }
      ],
      "description": "...",
      "details": {}
    }
  ],
  "recommended_action": "...",
  "checked_at": "2026-02-07T...",
  "created_by_context": "cron" | "deploy" | "migration"
}
```

---

## DATABASE SCHEMA

### `protocol_integrity_reports`

```sql
CREATE TABLE protocol_integrity_reports (
  id TEXT PRIMARY KEY,
  checked_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('healthy', 'degraded', 'unsafe', 'halted')),
  breach_count INTEGER NOT NULL,
  highest_severity TEXT NOT NULL CHECK (highest_severity IN ('info', 'warning', 'critical', 'fatal')),
  report_json JSONB NOT NULL,
  created_by_context TEXT NOT NULL CHECK (created_by_context IN ('cron', 'deploy', 'migration')),
  created_at TIMESTAMPTZ NOT NULL
);
```

### `system_protocol_mode`

```sql
CREATE TABLE system_protocol_mode (
  id TEXT PRIMARY KEY DEFAULT 'singleton',
  mode TEXT NOT NULL CHECK (mode IN ('normal', 'degraded', 'unsafe', 'halted')),
  reason TEXT,
  updated_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT singleton CHECK (id = 'singleton')
);
```

---

## RULES

**Never silently fix violations.**  
**Never hide violations.**  
**Always prefer halting over risking incorrect shared reality.**

ExecutionOS must **fail safe, not fail open**.

---

## COMPLETION CONDITION

ExecutionOS cannot operate if its constitutional guarantees are broken.

When finished:  
**The platform behaves like a governed network, not a backend service.**

---

## IMPLEMENTATION STATUS

✅ **All checks implemented:**
- Reality Consistency
- Finality Monotonicity
- Canonical Origin Requirement
- Verification Independence
- Assumption Liability Guarantee
- Reliance Safety
- Derived State Consistency
- Ledger Immutability

✅ **Platform enforcement:**
- Middleware checks on all authority endpoints
- Mode restrictions applied to responses
- Protocol status headers included

✅ **Operational infrastructure:**
- Cron endpoint (`/api/cron/protocol-guardian`)
- Pre-deploy hook script (`scripts/guardian-predeploy.ts`)
- Database schema (`protocol_integrity_reports`, `system_protocol_mode`)

---

## USAGE

### Manual Audit

```typescript
import { runFullGuardianAudit } from '@/lib/guardian/orchestrator'

const report = await runFullGuardianAudit('migration')
console.log('Status:', report.status)
console.log('Violations:', report.summary)
```

### Check System Mode

```typescript
import { getSystemProtocolMode } from '@/lib/guardian/mode'

const { mode, reason } = await getSystemProtocolMode()
if (mode === 'halted') {
  // System is halted
}
```

### Set System Mode (Admin Only)

```typescript
import { setSystemProtocolMode } from '@/lib/guardian/mode'

await setSystemProtocolMode({
  mode: 'normal',
  reason: 'Violations resolved',
})
```
