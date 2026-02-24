# Growth Architecture — Viral Bottom-Up Adoption

## Overview

ExecutionOS has been optimized for viral bottom-up adoption, frictionless execution, and inevitable trust dominance. The system spreads through usage — not sales.

## PHASE 1 — THE 60 SECOND WOW LOOP

### ✅ Install Surface Optimized

**`/public/install`** — Single clean page:
- Three steps only
- No product explanation
- No features list
- No AI language
- Single sentence headline: "Make independent systems agree on what happened."
- Live demo GIF placeholder (ready for actual GIF)
- Minimal verification utility

### ✅ Extension First-Run Experience

**Sidecar Panel** — Enhanced first-run:
- Auto-detects current site on pairing
- Suggests subject binding automatically
- Shows "Safe execution available" message
- Makes "Run all safe steps" prominent (primary button style)
- Clears first-run flag after initial use

### ✅ Closure Block Format

**Reference Blocks** — Infrastructural appearance:
- Format: `[Execution Reference]` (neutral, not promotional)
- Compact: `[Execution Reference: {id}.{hash}] Verify: {url}`
- Machine: `executionos://ref/{id}.{hash}`
- No branding, no marketing language
- Looks like infrastructure, not product

## PHASE 2 — PERFECT THE VIRAL LOOP

### ✅ Verification Page Clarity

**Top 3 Visible Elements:**
1. Plain language statement
2. What you should do
3. Responsibility

**Immediately Below:**
- Compatibility block (behavior, consistency, authority)
- Coordination level
- Mirror safety
- Reference state
- Reputation classification (operational_backbone display)

No jargon. No explanation paragraphs. Just facts.

### ✅ Compatibility Headers Always Present

**Verify API** always emits:
- `X-ExecutionOS-Behavior`
- `X-ExecutionOS-Authority`
- `X-ExecutionOS-Consistency`
- `X-ExecutionOS-Reference-State`
- `X-ExecutionOS-Reference`
- `X-ExecutionOS-Intent` (if active intent exists)
- `X-ExecutionOS-Coordination` (if active intent exists)
- `X-ExecutionOS-Conflict-Risk` (if active intent exists)

These headers allow external systems to adapt automatically.

### ✅ Ambient Reference Detection

**Sidecar Extension:**
- Detects reference blocks anywhere in visible DOM
- Shows indicator: "Verifiable operational outcome detected"
- Click opens verify page
- No background crawling, visible DOM only

## PHASE 3 — MAKE NON-ADOPTION IRRATIONAL

### ✅ Reputation Dominance Display

**Verify Page** — When `operational_backbone`:
- Shows: "This system acts as a primary operational reference for multiple counterparties."
- No bragging. No CTA. Just inevitability.

### ✅ Dependency Signal Reinforcement

**Verify Page** — When:
- 25+ finalized events
- Mirror safe
- Coordination level ≥ mirroring

Shows: "Systems are maintaining consistent operational state automatically."

### ✅ Default Publication Everywhere

**Every irreversible canonical event:**
- Publishes closure block
- Embeds reference block
- Appends to webhook payload
- Includes headers

**Updated:** Now also publishes for `firm`+ canonical events (not just `irreversible`).

No configuration required.

## PHASE 4 — OPERATOR CONFIDENCE POLISH

### ✅ Execution Health Page

**`/org/[id]/integrations/execution/health`** — Calm, minimal, clear:
- Guardian mode
- Connector health
- Devices
- Autopilot status
- Execution metrics
- Recent runs
- Feed

No clutter. No charts. Just clarity.

### ✅ Feed Polish

**Feed Entries** — Short, deterministic, human understandable:
- "Preparing to update ticket status."
- "Ticket status updated."
- "Execution paused by protocol safety."
- "Outcome finalized — proof published."

No secrets. No marketing tone.

## PHASE 5 — CATEGORY LOCK-IN

### ✅ Compatibility Contract Documentation

**`/public/compatibility`** — Public standard documentation:
- Behavior modes
- Authority levels
- Mirror safety
- Coordination states
- HTTP headers
- API endpoints

No onboarding. No signup. Just standard documentation.

### ✅ Reference Protocol Spec

**`/public/reference-spec`** — Public protocol spec:
- `executionos://ref` format
- Human-readable format
- Compact format
- HTTP headers
- Public endpoints
- Validation flow
- Embedding formats

Positions ExecutionOS as a protocol, not a product.

## Implementation Summary

### Files Created/Modified

**Install Experience:**
- `app/public/install/page.tsx` — Optimized 60-second install page

**Sidecar First-Run:**
- `packages/sidecar-extension/src/panel.js` — Enhanced first-run experience

**Verification Page:**
- `app/verify/event/[executionEventId]/page.tsx` — Reorganized for clarity

**Execution Health:**
- `app/org/[id]/integrations/execution/health/page.tsx` — Polished, minimal design

**Public Documentation:**
- `app/public/compatibility/page.tsx` — Compatibility contract docs
- `app/public/reference-spec/page.tsx` — Reference protocol spec

**Default Publication:**
- `lib/iosl/settlement-engine.ts` — Updated to publish firm+ events
- `lib/proof-propagation/publication-policy.ts` — Updated policy for firm+ events

## Hard Rules Enforced

✅ No marketing language  
✅ No "AI-powered"  
✅ No dashboards explaining features  
✅ No forced onboarding  
✅ No cross-org authentication  
✅ No central locking authority  
✅ No PII in public endpoints  
✅ No weakening of guardian or contract gates  
✅ No execution on assumed/must_rely/irreversible  
✅ No destructive execution in degraded mode  

## The Viral Loop

**Execute → Publish → Reference → Verify → Install → Execute**

1. User executes action
2. System publishes proof automatically
3. Reference block appears in external tool
4. Someone clicks reference → verify page
5. Verify page shows compatibility/coordination signals
6. User installs ExecutionOS
7. User executes → loop repeats

## End State

When mature:
- Systems reference ExecutionOS instead of verifying manually
- Mirror safety suppresses redundant checks
- Delegate mode becomes default for trusted orgs
- Compatibility headers become expected
- Reference blocks appear everywhere
- Install page converts without persuasion

**ExecutionOS is no longer optional. It is assumed.**
