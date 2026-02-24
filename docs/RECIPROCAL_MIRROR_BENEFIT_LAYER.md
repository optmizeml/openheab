# Reciprocal Mirror Benefit (RMB) Layer

**Presentation-only layer showing neutral operational drag avoided when counterparty repeatedly consumes ExecutionOS proof.**

## Overview

When a counterparty repeatedly consumes ExecutionOS proof (verification pages, receipt verifications, proof publications), the RMB Layer displays a single neutral, factual line quantifying operational drag avoided.

This is **presentation-only**. It does not modify `OperationalState`, finality, canonical truth, or proof artifacts.

## Core Principle

**RMB is read-only presentation.** It must NEVER modify underlying protocol truth or stored state.

It may ONLY display derived metrics computed from existing protocol events and encounter logs.

## Architecture

### 1. Benefit Computation

**Engine:** `lib/mutual-passive/benefit-engine.ts`

**Function:** `computeCounterpartyBenefit(supabase, { orgAId, orgBFingerprint, windowDays })`

**Data Sources (Privacy-Safe):**
- `counterparty_encounters`: Verification page opens, receipt verifications
- `proof_publications`: Proof propagation counts
- `execution_events`: Irreversible and must_rely events (canonical only)
- `operational_violations`: Conflict and counterfactual execution counts

**Metrics Computed:**
- `irreversibleEvents`: Count of irreversible, canonical events
- `mustRelyEvents`: Count of must_rely events
- `conflictEvents`: Count of conflicts/contradictions
- `receiptVerifications`: Count of receipt verification encounters
- `proofPageOpens`: Count of verification page opens
- `proofPublications`: Count of proof publications
- `counterfactualExecutions`: Count of counterfactual execution violations

**Estimation Model (Conservative):**
- `estimatedManualChecksAvoided = min(irreversibleEvents + mustRelyEvents + receiptVerifications, proofPageOpens)`
- `estimatedFollowupsAvoided = floor(estimatedManualChecksAvoided * 0.6)`

### 2. Eligibility Rules

**Show benefit ONLY when:**
- Guardian mode is `normal` (not degraded/unsafe/halted)
- `conflictEvents === 0`
- `counterfactualExecutions === 0`
- `irreversibleEvents + mustRelyEvents >= 3` (minimum signal)

**If any condition fails:**
- `eligibility.show = false`
- `copy.line = ''` (empty, do not show reason to counterparty)

### 3. Copy Line Generation

**Format (ONE neutral line only):**
```
In the last {windowDays} days, repeated finalized outcomes reduced follow-up verification work by approximately {estimatedManualChecksAvoided} checks.
```

**Banned Words:**
- "ExecutionOS", "platform", "product", "integrate", "dashboard", "feature"
- "signup", "demo", "pricing", "trial", "buy"

**No Currency Symbols:**
- No "$", "£", "€" or any currency amounts

### 4. Rollup Table (Optional, Recommended)

**Table:** `counterparty_benefit_rollups`

Pre-computes benefit summaries for fast display on verification pages.

**Cron Job:** `/api/cron/counterparty-benefit-rollup`

- Processes unique org + fingerprint pairs from `counterparty_encounters`
- Computes benefit summaries
- Upserts into rollup table
- Batch limit: `BENEFIT_ROLLUP_BATCH` (default 200)

### 5. Display Locations

#### Verification Page (`/verify/event/[executionEventId]`)

**Conditions:**
- Event is canonical
- Finality >= firm
- Not conflict state
- Guardian mode is normal
- Benefit eligibility.show === true

**Rendering:**
- Small neutral text block (no styling beyond default)
- No buttons, no links, no "learn more"
- Hidden in compact mode (`?compact=true`)

#### Receipt Verification (Optional)

**Endpoint:** `/api/verify/receipt` (text format only)

**Conditions:**
- Guardian normal
- Receipt verifies
- Counterparty fingerprint can be derived (from referrer or param)

**Format:**
- Appended as single line at end of text response
- NOT included in JSON payloads (keep receipts portable)

#### Enrollment Pack (Already Evidence Infrastructure)

**Location:** `lib/enrollment/pack-generation.ts`

**Section:** "Observed avoided work" (factual, no sales)

**Content:**
- Derived from benefit summary
- Same eligibility rules apply

## Privacy Guarantees

- **No PII**: Uses domain fingerprints only (`referrer:`, `acct:`, `email_domain:`, `org:`)
- **No Amounts**: No currency symbols, no invoice numbers, no merchant names
- **No Emails**: Domain-level only, never full email addresses
- **No Customer Data**: Only operational event counts

## Safety Rules

- **Guardian Degraded**: RMB disabled (do not display)
- **Conflicts Present**: RMB disabled (do not display)
- **Counterfactual Executions**: RMB disabled (do not display)
- **Insufficient Signal**: RMB disabled (do not display)

## Determinism & Caching

- **Deterministic**: Same inputs produce same outputs
- **Cacheable**: Rollup table enables fast reads
- **Stable Rules**: Eligibility and estimation formulas are fixed

## What RMB NEVER Does

1. ❌ **Never modifies `OperationalState`**
2. ❌ **Never changes finality or canonical status**
3. ❌ **Never alters proof artifacts**
4. ❌ **Never stores PII**
5. ❌ **Never uses marketing language**
6. ❌ **Never shows currency amounts**
7. ❌ **Never appears in public proof JSON endpoints**
8. ❌ **Never displays during guardian degradation**

## Protocol Compliance

- **External protocol routes**: Remain `OperationalState`-only
- **Public proof JSON**: No RMB data included
- **Internal cron endpoints**: Service-auth gated
- **Presentation-only**: No state mutations

## Definition of Done

Correct when:
A counterparty opening a verification link sees a single neutral line quantifying avoided verification work, with no PII, no marketing language, and automatic suppression during any instability.

## See Also

- [Mutual Passive Negotiation Layer](./MUTUAL_PASSIVE_NEGOTIATION_LAYER.md)
- [Counterparty Enrollment Trigger](./COUNTERPARTY_ENROLLMENT_TRIGGER.md)
- [Proof Propagation Engine](./PROOF_PROPAGATION_ENGINE.md)
