# ExecutionOS System Definition

**The coordination protocol that publishes shared operational reality.**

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

## CORE PRIMITIVE

All external interfaces must **only** return or stream this structure:

```typescript
OperationalState {
  subject: { type: string, fingerprint: string }
  state: string
  finality: "soft" | "firm" | "irreversible"
  canonical: boolean
  assumed: boolean
  reliance: "advisory" | "safe_to_rely" | "must_rely"
  authority_stage: "advisory" | "blocking" | "native"
  effective_at: timestamp
  proof: {
    execution_event_id?: string
    settlement_id?: string
    hash_proof?: string
    chain_proof?: Record<string, unknown>
  }
}
```

**CRITICAL:** No endpoint may return decisions, permissions, approvals, or allow/deny semantics.

Software derives behavior from truth.

---

## SYSTEM PRINCIPLES

### 1. ExecutionOS never tells software what to do.
   It describes what is true.

### 2. External systems mirror state.
   They do not execute workflows independently.

### 3. If finality = irreversible:
   - State becomes read-only
   - Local logic must stop
   - This is canonical reality

### 4. If assumed = true:
   - External systems must not execute workflow

### 5. If reliance = must_rely:
   - Accepting ExecutionOS reduces liability
   - Ignoring it increases liability

### 6. All multi-party agreement requires canonical execution events.

---

## ARCHITECTURE LAYERS

ExecutionOS operates in layers:

1. **Truth Layer**
   - Produces authoritative state from verification

2. **Settlement Layer**
   - Creates shared finality between organizations

3. **Derived Reality Layer**
   - External systems mirror state via subscription

4. **Assumption Layer**
   - Systems skip execution based on irreversible finality

5. **Reliance Layer**
   - Trusting the event is safer than re-verifying

6. **Expectation Layer**
   - Future states can be predicted and safely prepared

7. **Convergence Layer**
   - Non-adoption becomes operationally expensive

8. **Guardian Layer**
   - System halts if guarantees are violated

9. **Governance Layer**
   - Protocol rules cannot silently change

---

## PROTOCOL GUARANTEES

The system **MUST** enforce:

- ✅ **Finality monotonicity** - Cannot downgrade
- ✅ **Append-only evidence ledger** - History cannot be rewritten
- ✅ **Canonical event identity** - Unique, verifiable events
- ✅ **Two-source verification independence** - Multiple verification sources
- ✅ **No conflicting truths** - Single source of truth
- ✅ **No silent ambiguity** - All states are explicit
- ✅ **Backward compatible history** - Past states remain valid
- ✅ **Deterministic replay** - Same inputs = same outputs

**If violated → system enters halted mode.**

---

## INTEGRATION MODEL

External systems integrate using **only**:

```typescript
subscribeStates()
applyOperationalState(state)
```

They **delete**:
- ❌ Workflow engines
- ❌ Polling
- ❌ Reconciliation
- ❌ Retry logic

ExecutionOS becomes upstream operational infrastructure.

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

## PRODUCT POSITIONING

ExecutionOS is positioned as:

**"Software that makes systems agree on reality."**

Not automation.  
Not AI.  
Not orchestration.

The core value is **eliminating disagreement between systems**.

---

## WHEN WRITING NEW CODE

Always ensure:

1. ✅ Output is `OperationalState`
2. ✅ State can be deterministically replayed
3. ✅ External systems can mirror without interpreting logic
4. ✅ No endpoint returns permission-style responses
5. ✅ Behavior derives from state fields only

---

## GOAL

ExecutionOS becomes infrastructure similar to DNS or payments:
systems depend on its events as shared truth.

**Your job is to implement features consistent with a coordination protocol, never a workflow execution product.**

---

## REPLACEMENTS

ExecutionOS replaces:
- ❌ Reconciliation logic
- ❌ Retries
- ❌ Polling
- ❌ Webhook repair
- ❌ Duplicate detection
- ❌ Distributed workflow state machines

It does this by publishing a canonical primitive called `OperationalState`.

---

**This is the system definition. All code must align with these principles.**
