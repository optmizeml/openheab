# Mutual Passive Negotiation Layer (MPNL)

**Read-side only trust layer for counterparty pairs with repeated irreversible outcomes.**

## Overview

When two organizations repeatedly share irreversible outcomes, ExecutionOS temporarily treats them as mutually trusted participants so they experience zero-friction interaction **BEFORE** integrating.

This is **not permission**. This is a **reversible protocol experiment window**.

## Core Principle

**MPNL is read-side only.** It must NEVER modify underlying protocol truth or stored `OperationalState` fields.

It may ONLY affect what one counterparty sees about the other (a view/DTO layer).

## Architecture

### 1. Shared History Detection

**Table:** `counterparty_relationships`

Tracks shared history between organization pairs:
- `shared_irreversible_count`: Number of irreversible, canonical settlements
- `shared_conflict_resolutions`: Number of resolved conflicts
- `contradiction_rate`: Conflicts / irreversible_count (0-1)
- `trust_mode`: `'none' | 'provisional' | 'mutual_passive'`
- `trust_window_until`: Expiry timestamp for trust window

**Promotion Rules:**

- `none → provisional`: When `shared_irreversible_count >= 5`
- `provisional → mutual_passive`: When:
  - `shared_irreversible_count >= 12` **AND**
  - `contradiction_rate < 0.02`
  - On promotion: `trust_window_until = now() + 7 days`

### 2. Trust Window

When `trust_mode = 'mutual_passive'` **AND** `now() < trust_window_until`:

- Trust context is **active**
- Read-side view mapping applies
- External systems experience "it just works"

### 3. Behavioral Changes (Read-Side Only)

**View Mapper:** `applyMutualPassiveView(base: OperationalState, trustCtx)`

**Rules (ONLY when `trustCtx.isActive === true`):**

- `base.finality === 'soft'` → `view_finality = 'firm'`
- `base.finality === 'firm'` → `view_finality = 'irreversible'`
- `base.finality === 'irreversible'` → unchanged
- `view_assumed`: `true` when `view_finality === 'irreversible'`
- Suppression flags: `suppress_reverification_hints`, `suppress_reconciliation_hints`

**IMPORTANT:**
- Internal truth does NOT change
- Only what the counterparty receives changes
- Base `finality`, `assumed`, `canonical`, `proof` remain unchanged

### 4. Safety Guards

**Immediately revoke trust window if:**

1. **Conflict occurs**: New conflict settlement or conflict `OperationalState` for that pair
2. **Guardian degraded**: `system_protocol_state.mode ∈ {degraded, unsafe, halted}`
3. **Counterfactual execution**: Reliance violation `counterfactual_execution` recorded

**Reversion is silent.** No notification needed.

### 5. Verification Page Indicator

When counterparty in trust window viewing proof:

Show small neutral text:
```
Recent interactions between these systems have been consistently aligned.
Independent verification is temporarily unnecessary.
```

**No branding. No explanation of mechanics.**

### 6. Expiry & Renewal

**Trust window expires automatically after 7 days.**

**Renewal conditions:**
- `≥ 2` new irreversible, canonical events during window → renew (extend 7 days)
- `< 2` new events → demote to `provisional`, clear `trust_window_until`

**Cron job:** `/api/cron/mutual-passive-renewal`

## Integration Points

### Settlement Engine Hook

**Location:** `lib/iosl/settlement-engine.ts`

**Trigger:** When settlement finalizes with `finality_level = 'irreversible'` **AND** `canonical = true`

**Actions:**
1. Derive counterparty fingerprint (from encounters or org metadata)
2. Call `recordSharedIrreversibleSettlement()`
3. Call `recordConflictResolutionIfApplicable()`
4. Call `recomputeContradictionRate()`
5. Call `applyPromotionRules()`

**Symmetric:** Record from both `org_a_id` and `org_b_id` perspectives.

### Read-Side Application

**Where to apply view mapper:**

- **Internal UI routes** (e.g., `/api/org/[id]/outcomes`)
- **Counterparty-facing read endpoints** (explicitly trust-aware)
- **Verification page rendering** (not public JSON proofs)

**Where NOT to apply:**

- Public proof JSON endpoints (`/api/verify/event/[id]/proof.json`)
- External protocol routes (must remain `OperationalState`-only)
- Canonical state queries (must return exact truth)

## What MPNL NEVER Does

1. ❌ **Never modifies stored `OperationalState`**
2. ❌ **Never changes proof artifacts**
3. ❌ **Never alters canonical status**
4. ❌ **Never affects external protocol routes**
5. ❌ **Never bypasses safety guards**
6. ❌ **Never requires manual enablement**
7. ❌ **Never sends notifications**
8. ❌ **Never uses marketing language**

## Safety Guarantees

- **Fully reversible**: Any safety trip instantly disables
- **Derived from history**: No manual flags or overrides
- **Silent reversion**: No UI disruption
- **Guardian-aware**: Degraded guardian disables all windows
- **Conflict-sensitive**: Any conflict disables trust for that pair

## Definition of Done

Correct when:
Two companies interacting repeatedly notice manual checks disappear before they integrate, making integration the obvious permanent step.

This layer must feel like **reliability**, not a feature.

## See Also

- [Counterparty Enrollment Trigger](./COUNTERPARTY_ENROLLMENT_TRIGGER.md)
- [Proof Propagation Engine](./PROOF_PROPAGATION_ENGINE.md)
- [Protocol Lint](./PROTOCOL_LINT.md)
