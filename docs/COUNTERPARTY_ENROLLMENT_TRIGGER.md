# Counterparty Enrollment Trigger Layer

**Protocol gravity, not conversion optimization.**

## Overview

When external companies repeatedly encounter ExecutionOS proof links during normal operations, ExecutionOS automatically prepares and delivers context-aware enrollment packages.

This feels like:
- DNS propagation
- Payment network onboarding
- Carrier tracking integration

**NOT** a marketing funnel, signup modal, or sales CTA.

The system reacts to behavior.

## Architecture

### 1. Encounter Tracking

**Table:** `counterparty_encounters`

Tracks when external companies encounter ExecutionOS proofs:
- Verification page opened
- Receipt verified
- Proof propagated externally

**Fingerprint Rules:**
1. Prefer verified email domain from `linked_records`
2. Fallback: HTTP referrer domain
3. Fallback: Adapter system external account id (hashed)

**No PII storage.** Domain-level only.

### 2. Enrollment Readiness Score

**Formula:**
```
score =
  + irreversible settlements * 3
  + must_rely receipts * 4
  + conflict resolutions * 5
  + derived state matches * 2
  - counterfactual actions * 6
```

**Threshold:** 25

**Helper:** `computeCounterpartyReadiness(counterparty)`

### 3. Enrollment Pack Generation

When readiness >= threshold:

**`generateEnrollmentPack(counterparty)`**

Creates document with 4 sections:

#### Section 1 — What you already rely on
List last 5 events they consumed

#### Section 2 — What changes if you connect
Replace manual verification steps they performed:
- Manual verification requests
- Confirmation email chains
- Dispute investigation on finalized outcomes

#### Section 3 — Operational guarantees gained
Derived from protocol features:
- No reconciliation needed for irreversible outcomes
- No confirmation emails required for must-rely outcomes
- No disputes possible on irreversible outcomes

#### Section 4 — Minimal integration instructions
3 steps only:
1. `subscribeStates()`
2. `applyOperationalState()`
3. Delete workflows

**NO pricing. NO marketing text. NO sales language.**

### 4. Delivery

**Delivery Conditions:**
- They encounter another irreversible proof
- AND pack not delivered in last 14 days

**Channel Priority:**
1. Same adapter channel (Jira/Zendesk/Slack)
2. Verification page banner
3. Compact proof footer

**Message Style:**
```
Your system has processed multiple finalized outcomes from the same source.
You can automate this interaction.

This document explains how to remove the remaining manual checks.
```

**Never:**
- "Sign up"
- "Book a demo"
- "Try our platform"

### 5. Verification Page Behavior

If counterparty ready AND viewing proof:

Show small neutral notice:
```
Your system has processed multiple finalized outcomes from the same source.
You can automate this interaction.
```

Link to enrollment pack.

**No colors, no animation, no CTA styling.**

### 6. Safety Rules

**Do NOT trigger for:**
- Single encounters
- Advisory finality
- Degraded guardian mode
- Conflicts not resolved

**Do NOT use cookies or tracking scripts.**
All behavior derived from protocol events only.

## API Endpoints

### GET /api/enrollment/pack

**Public endpoint** (no auth required)

**Query params:**
- `fingerprint`: Counterparty fingerprint
- `org`: Organization ID

**Response:** Enrollment pack JSON

## Cron Job

### GET /api/cron/enrollment-readiness

**Background job** (requires `CRON_SECRET`)

Processes counterparty readiness:
1. Computes readiness scores
2. Generates packs for ready counterparties
3. Marks packs for delivery

Runs periodically (configure in cron scheduler).

## Definition of Done

Correct when:
A company receiving multiple receipts naturally decides to integrate because continuing manual verification feels irrational.

This is **protocol gravity**, not conversion optimization.

## See Also

- [Proof Propagation Engine](./PROOF_PROPAGATION_ENGINE.md)
- [Receipt Object Standard](./RECEIPT_OBJECT_STANDARD.md)
- [Adoption Pack](./ADOPTION_PACK.md)
