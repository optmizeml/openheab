# GOVERNANCE LOCK LAYER

**Constitutional Upgrade Control**

ExecutionOS has two classes of behavior:

## Mutable Behavior (Can Change Anytime)

- Detection heuristics
- Ranking logic
- Optimizations
- Integration connectors
- Learning logic
- Performance improvements

## Constitutional Behavior (Cannot Change Silently)

- Finality meaning
- Settlement rules
- Reliance guarantees
- Canonical origination rules
- Skip execution contract
- Assumption liability
- Evidence validity
- Derived state authority
- Ledger immutability
- Operational state semantics

**If any of those change → the system requires a public upgrade proposal + delay window.**

No exceptions.

---

## SECTION 1 — Protocol Version Registry

**Database Schema:** `155_protocol_versioning.sql`

**Tables:**

### `protocol_versions`
- `id` UUID PK
- `version` TEXT (semver)
- `constitutional_hash` TEXT
- `created_at` TIMESTAMPTZ
- `activated_at` TIMESTAMPTZ (nullable)
- `status` ENUM: `proposed | pending_activation | active | superseded | rejected`
- `activation_delay_hours` INTEGER (default 72)
- `proposed_by` TEXT
- `notes` TEXT

### `constitutional_rules`
- `id` UUID PK
- `rule_key` TEXT UNIQUE
- `description` TEXT
- `hash` TEXT
- `protected` BOOLEAN (default true)

### `system_protocol_state` (singleton)
- `current_version_id` UUID
- `mode` ENUM: `normal | pending_upgrade | frozen`
- `last_checked` TIMESTAMPTZ

---

## SECTION 2 — Constitutional Rule Hashing

**File:** `lib/governance/constitution-hash.ts`

The hash is derived **ONLY** from protected protocol semantics.

**DO NOT hash source files.** Hash semantic rule definitions.

**Canonical rule map:**
- `finality_rules`
- `reliance_rules`
- `assumption_rules`
- `canonical_origin_rules`
- `ledger_rules`
- `derived_state_rules`
- `skip_execution_rules`
- `authority_stage_rules`

Serialize deterministic JSON → SHA256

**Function:** `computeConstitutionalHash(): Promise<string>`

---

## SECTION 3 — Upgrade Proposal Flow

**File:** `lib/governance/propose-upgrade.ts`

**Function:** `proposeProtocolUpgrade({ version, notes, proposedBy })`

**Flow:**
1. Compute new constitutional hash
2. Compare to current active version
3. If identical → auto activate
4. If different → create version `status = proposed`
5. Set `activation_delay_hours = 72`
6. Set system `mode = pending_upgrade`

**Returns:** Upgrade summary with status and activation time

---

## SECTION 4 — Activation Delay Enforcement

**Cron Endpoint:** `GET /api/cron/protocol-activation`

**Logic:**

For each `proposed` version:

- If `now > created_at + activation_delay_hours`
- AND no guardian violations
- AND not rejected

→ Set `status = active`
→ Supersede previous version
→ `system_protocol_state.current_version_id = id`
→ System `mode = normal`

**If constitutional hash changes during delay → restart delay**

---

## SECTION 5 — Runtime Enforcement Middleware

**File:** `lib/governance/enforcement.ts`

**Middleware runs BEFORE authority and delegation endpoints.**

**Behavior:**

- If `system mode == pending_upgrade`
  → Include header: `X-ExecutionOS-Protocol-Change: pending`

- If request attempts behavior violating active constitutional rules
  → Block operation
  → Create `protocol_integrity_report`
  → Set guardian mode `unsafe`

- If `system mode == frozen`
  → Return `503`

**Integrated into:**
- `/api/authority/pre-check`
- `/api/authority/check`
- `/api/authority/authorize`
- `/api/delegate/execute`

---

## SECTION 6 — Guardian Integration

**Modified:** `lib/guardian/orchestrator.ts`

**Before computing integrity:**

```typescript
currentHash = computeConstitutionalHash()
activeHash = protocol_versions.constitutional_hash

If mismatch AND version not pending
→ fatal violation
→ halt system
```

**This prevents silent rule modification via code change.**

---

## SECTION 7 — Public Upgrade Visibility

**Endpoint:** `GET /api/protocol/status`

**Returns:**
- `current_version`
- `pending_version`
- `activation_time`
- `constitutional_change` boolean
- `affected_rules` list

**No auth required.** Allows integrators to adapt.

---

## SECTION 8 — Backward Compatibility Protection

**File:** `lib/governance/compatibility.ts`

**If constitutional change detected:**
- Settlements created under old version remain valid
- Evidence ledger verification must accept historical rule set
- OperationalState replay uses historical semantics

**Store `version_id` in:**
- `settlement_records`
- `execution_events`
- `evidence_ledger`

**Functions:**
- `getRecordProtocolVersion()` - Get version for a record
- `setRecordProtocolVersion()` - Store version when creating records
- `verifyRecordCompatibility()` - Verify record is valid under its version

**Updated:**
- `lib/iosl/settlement-engine.ts` - Sets `protocol_version_id` on settlement creation
- `lib/anchor/event-identity.ts` - Sets `protocol_version_id` on event creation
- `lib/rrl/evidence-ledger.ts` - Sets `protocol_version_id` on ledger entry

---

## SECTION 9 — Safety Guarantees

The system guarantees:

1. **No silent behavior change** - Constitutional hash mismatch → halt
2. **No retroactive truth change** - Old records remain valid under their version
3. **No invalidation of past evidence** - Historical verification accepts old rules
4. **No weakening of reliance guarantees without delay window** - 72-hour delay required
5. **Guardian halts if violated** - Hash mismatch detected → fatal violation

---

## DEFINITION OF DONE

ExecutionOS now has:

✅ **Immutable constitutional semantics** - Hash-based verification  
✅ **Visible upgrade windows** - Public status endpoint  
✅ **Automatic enforcement** - Middleware blocks violations  
✅ **Guardian validation** - Hash checked before operations  
✅ **Backward compatible history** - Version IDs stored in records  
✅ **Trustable operational behavior** - No silent changes possible

**ExecutionOS is now safe to rely on as infrastructure.**

---

## USAGE

### Propose Upgrade

```typescript
import { proposeProtocolUpgrade } from '@/lib/governance/propose-upgrade'

const result = await proposeProtocolUpgrade({
  version: '2.0.0',
  notes: 'Updated finality rules',
  proposedBy: 'admin@example.com',
  activationDelayHours: 72,
})

if (result.status === 'proposed') {
  console.log('Upgrade proposed. Activation:', result.activation_time)
}
```

### Check Protocol Status

```bash
curl https://api.executionos.com/api/protocol/status
```

### Manual Activation (Admin)

```typescript
import { createClient } from '@/lib/supabase/server'

const supabase = await createClient()
await supabase
  .from('protocol_versions')
  .update({ status: 'active', activated_at: new Date().toISOString() })
  .eq('id', versionId)
```

---

## IMPLEMENTATION STATUS

✅ **All sections implemented:**
- Protocol version registry
- Constitutional rule hashing
- Upgrade proposal flow
- Activation delay enforcement
- Runtime enforcement middleware
- Guardian integration
- Public upgrade visibility
- Backward compatibility protection
- Safety guarantees enforced
