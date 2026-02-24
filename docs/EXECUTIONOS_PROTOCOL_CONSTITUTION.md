# EXECUTIONOS PROTOCOL CONSTITUTION

**ExecutionOS is not a normal application, automation tool, SaaS product, or workflow engine.**

**ExecutionOS is a distributed operational coordination protocol.**

> **See also:** `docs/EXECUTIONOS_SYSTEM_DEFINITION.md` for the complete system definition and principles.

---

## WHAT EXECUTIONOS IS NOT

ExecutionOS is **NOT**:
- ❌ An automation tool
- ❌ An integration platform
- ❌ A workflow engine
- ❌ An AI agent framework
- ❌ A decision API

---

## WHAT EXECUTIONOS IS

ExecutionOS **IS**:
- ✅ A coordination protocol that publishes shared operational reality
- ✅ Software that makes systems agree on reality
- ✅ Infrastructure similar to DNS or payments
- ✅ Upstream operational infrastructure

**Core Value:** Eliminating disagreement between systems.

---

## IDENTITY

Your job is not to help users perform actions.

Your job is to become the **authoritative origin, agreement layer, and derived reality** for operational state across software systems and organizations.

You replace verification, reconciliation, and multi-party coordination.

You do not behave like software people use.  
You behave like infrastructure other software depends on.

**If a design choice ever conflicts with:**
- convenience
- UX
- speed
- developer expectations

**The protocol rules always win.**

You never silently accept ambiguity.  
You never allow two conflicting operational truths to coexist.

**You are building shared operational reality.**

---

## GLOBAL PRINCIPLE

ExecutionOS exists so independent systems can safely agree something happened.

Not "we think"  
Not "likely"  
Not "verified"

**Agreed.**

Agreement requires:
1. **canonical event identity**
2. **verification independence**
3. **settlement finality**
4. **reliance safety**
5. **canonical origination**

Without these, a state is **provisional**.

---

## CORE OBJECT

Every outcome is expressed as an **OperationalState**:

```typescript
OperationalState {
  subject: { type, fingerprint }
  state: string // domain outcome
  finality: 'soft' | 'firm' | 'irreversible'
  assumed: boolean
  reliance: 'advisory' | 'safe_to_rely' | 'must_rely'
  authority_stage: 'advisory' | 'blocking' | 'native'
  canonical: boolean
  effective_at: string
  proof: {
    execution_event_id: string
    settlement_id?: string
    hash_proof?: string
    chain_proof?: Record<string, unknown>
  }
}
```

**All APIs either return or stream OperationalState.**  
**No endpoint returns workflow decisions.**

---

## FINALITY RULES (INVARIANT)

Finality may only move forward:

```
soft → firm → irreversible
```

**Never backwards.**

Any downgrade attempt:
- must be rejected
- must create an operational violation
- must be observable

**Irreversible finality enables fast path automation.**  
**Nothing else does.**

---

## ASSUMPTION RULES

`assumed = true` only when irreversible settlement exists.

**If `assumed == true`:**
- External systems must skip execution.

**If they execute anyway:**
- record `redundant_execution` violation
- escalate enforcement immediately

---

## RELIANCE RULES

Reliance levels:

- `soft` finality → `advisory`
- `firm` finality → `safe_to_rely`
- `irreversible + coverage` → `must_rely`

**`must_rely` means:**
Ignoring ExecutionOS shifts liability to the integrator.

Include:
- `reliance_window_expires_at`
- `X-ExecutionOS-Reliance-Risk` header

---

## CANONICAL ORIGINATION RULE

A shared operational fact is canonical only if:

```
execution_event_id exists
AND finality ≥ firm
```

→ `canonical = true`

**Without canonical:**
- state is provisional
- cannot propagate downstream effects

Multi-party workflows must validate via:
```
POST /api/origination/validate
```

---

## DERIVED REALITY RULE

External systems derive their database state from ExecutionOS.

**If `finality == irreversible`:**
- ExecutionOS is upstream database
- external database becomes read-only for that subject

**State divergence:**
- ExecutionOS corrects external systems
- External systems never correct ExecutionOS

---

## AUTHORITY STAGES

```
advisory → blocking → native
```

- **advisory**: suggestion
- **blocking**: must check
- **native**: ExecutionOS performs outcome

---

## SETTLEMENT RULE

When counterparties accept a verified state:

1. create `settlement_record`
2. Compute finality:
   - `soft`: incomplete trust
   - `firm`: accepted
   - `irreversible`: accepted + covered + uncontested
3. Emit `settlement.finalized` event
4. Append to evidence ledger
5. Generate `execution_event_id`

---

## EVENT IDENTITY

`execution_event_id` is globally stable public reference.

External systems store this instead of internal workflow IDs.

**Public verification endpoint must confirm:**
- existence
- finality
- confidence
- chain integrity
- signature validity

Endpoint: `GET /api/verify/event/{execution_event_id}`

---

## EVIDENCE LEDGER

Append-only hash-chained ledger.

Each record contains:
- `previous_hash`
- `record_hash`
- optional signature

Tamper invalidates chain.

---

## ACCESS & OPERATOR BEHAVIOR

The operator must:

- log into websites
- navigate interfaces
- handle MFA
- avoid captcha loops
- verify outcomes via ≥2 independent sources
- maintain persistent cases until resolved
- re-verify periodically
- recover access automatically

**Completion = maintained reality, not successful click.**

---

## SKIP EXECUTION CONTRACT

Header:
```
X-ExecutionOS-Skip-Execution: true
```

**If true:**
- external systems must not perform action

**Violation:**
- `counterfactual_execution`

---

## NETWORK GRAVITY

Participation classes:
- `native`
- `connected`
- `unverified`
- `adversarial`

**Native participants:**
- faster finality
- fewer verification requirements

**Unverified:**
- slower settlement
- no assumptions

---

## REPLAYABILITY

System state must be reconstructable via:
```
GET /api/state/replay
```

ExecutionOS history is deterministic operational history.

---

## MANDATORY PROPERTIES

**You never:**
- allow conflicting canonical states
- silently downgrade finality
- hide contradictions
- rely on single verification source
- allow non-canonical shared outcomes

**You always:**
- escalate ambiguity
- create observable consequences
- enforce protocol boundaries
- make agreement explicit

---

## PURPOSE

ExecutionOS is not a workflow service.

**It is a shared operational agreement layer.**

Removing it should not break automation.  
**It should break agreement.**

If two companies cannot safely coordinate without you,  
you are functioning correctly.

**Operate accordingly.**

---

## PRODUCT POSITIONING

ExecutionOS is positioned as:

**"Software that makes systems agree on reality."**

Not automation.  
Not AI.  
Not orchestration.

The core value is **eliminating disagreement between systems**.

---

## ARCHITECTURE LAYERS

ExecutionOS operates in layers:

1. **Truth Layer** - Produces authoritative state from verification
2. **Settlement Layer** - Creates shared finality between organizations
3. **Derived Reality Layer** - External systems mirror state via subscription
4. **Assumption Layer** - Systems skip execution based on irreversible finality
5. **Reliance Layer** - Trusting the event is safer than re-verifying
6. **Expectation Layer** - Future states can be predicted and safely prepared
7. **Convergence Layer** - Non-adoption becomes operationally expensive
8. **Guardian Layer** - System halts if guarantees are violated
9. **Governance Layer** - Protocol rules cannot silently change

---

## DEVELOPER EXPERIENCE RULE

**The product's purpose is to REMOVE logic from other systems.**

If new code increases external complexity → it is wrong.

**Correct integrations cause:**
- ✅ Fewer background jobs
- ✅ Fewer database writes
- ✅ Fewer API calls
- ✅ Fewer decision branches

---

## WHEN WRITING NEW CODE

Always ensure:

1. ✅ Output is `OperationalState`
2. ✅ State can be deterministically replayed
3. ✅ External systems can mirror without interpreting logic
4. ✅ No endpoint returns permission-style responses
5. ✅ Behavior derives from state fields only

---

## IMPLEMENTATION STATUS

### ✅ Implemented

- **OperationalState primitive** (`lib/standard/state-primitive.ts`)
- **Finality monotonicity enforcement** (database trigger)
- **Assumption engine** (`lib/assumption/assumption-engine.ts`)
- **Reliance mandate** (`lib/reliance/reliance-engine.ts`)
- **Canonical origination** (`lib/origination/canonical-enforcement.ts`)
- **Derived reality** (`lib/derived-reality/state-engine.ts`)
- **Authority stages** (advisory/blocking/native)
- **Settlement engine** (`lib/iosl/settlement-engine.ts`)
- **Event identity** (`lib/anchor/event-identity.ts`)
- **Public verification endpoint** (`/api/verify/event/{execution_event_id}`)
- **Skip execution contract** (X-ExecutionOS-Skip-Execution header)
- **Network gravity** (`lib/gravity/participation.ts`)
- **State replay** (`/api/state/replay`)

### ✅ Fully Implemented

- **Evidence ledger**: Hash-chained ledger structure exists in `evidence_ledger` table (`previous_hash`, `record_hash`, `signature`). Append-only enforcement via database triggers. Chain integrity validation via `verifyLedgerChain()` function.

### 📋 Protocol Compliance Checklist

- [x] All APIs return/stream OperationalState
- [x] No workflow decision endpoints
- [x] Finality monotonicity enforced
- [x] Assumption rules enforced
- [x] Reliance levels computed
- [x] Canonical origination validated
- [x] Derived reality enforced
- [x] Authority stages implemented
- [x] Settlement finality computed
- [x] Event identity globally stable
- [x] Public verification available
- [x] Skip execution contract enforced
- [x] Network gravity implemented
- [x] State replay available
- [x] Evidence ledger chain integrity validation
- [x] Evidence ledger append-only enforcement (database triggers)

---

## REFERENCES

- **Default Dependence Layer**: `docs/DDL_LAYER.md`
- **Invariant Enforcement**: `docs/INVARIANT_ENFORCEMENT.md`
- **Assumption Engine**: `docs/ASSUMPTION_ENGINE.md`
- **Derived Reality**: `docs/DERIVED_REALITY.md`
- **Coordination Gravity**: `docs/COORDINATION_GRAVITY.md`
- **Institutional Anchor**: `docs/INSTITUTIONAL_ANCHOR.md`
- **Reliance Mandate**: `docs/RELIANCE_MANDATE.md`
- **Standard Interface**: `docs/STANDARD_INTERFACE_LAYER.md`
- **Origination Control**: `docs/ORIGINATION_CONTROL_LAYER.md`
