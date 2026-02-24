# Trustworthy Autonomy + Adoption Layer — Implementation Summary

ExecutionOS is implemented as **calm, inevitable operational infrastructure** — not perceived as an AI tool. Safety, determinism, neutral language, visual calmness, clarity, and adoption psychology are enforced.

---

## Section 1 — Non-Negotiables (Hard Rules)

These are enforced and never weakened:

- **No execution** when: `assumed`, `reliance = must_rely`, `finality = irreversible`
- **Guardian**: `halted`/`unsafe` → block all; `degraded` → non-destructive allowlist only
- **No PII** in public endpoints or references
- **EXTERNAL_PROTOCOL** routes return OperationalState only
- **All execution**: idempotency-claimed, scope-gated, budget-gated, circuit-breaker protected
- **References**: append-only, never modify user text, no branding, verifiable independently
- **UI language**: no AI/automation/productivity terms (see Calm Infrastructure Design)

---

## Section 2 — Trust Kernel (Single Enforcement Authority)

### Files

- `lib/kernel/trust-kernel.ts` — Single enforcement choke point
- `tests/kernel/trust-kernel.test.ts` — Tests for every decision path
- `docs/TRUST_KERNEL.md` — Documentation

### Decision Codes

`evaluateExecutionContract()` returns structured codes:

- `skipped_by_contract` — assumed / must_rely / irreversible
- `blocked_guardian` — halted or unsafe
- `blocked_budget` — budget exceeded
- `blocked_circuit_open` — provider circuit open
- `blocked_slo_exceeded` — SLO exceeded
- `blocked_safe_mode` — safe mode blocked action
- `allowed_non_destructive` — guardian degraded; only non-destructive steps
- `allowed_full` — normal; full execution allowed

All execution entrypoints call the kernel **before** planning; no component bypasses it.

### Manual Verification

1. Contract: set `assumed=true` in operational state → blocked, `skipped_by_contract`
2. Guardian: set mode `halted` → blocked, `blocked_guardian`
3. Degraded: set mode `degraded` → allowed with `allowed_non_destructive`, `nonDestructiveOnly === true`
4. Normal: default → `allowed_full`

### Tests

```bash
npm test -- tests/kernel/trust-kernel.test.ts
```

---

## Section 3 — Safe Agent Planner (Planner Only, Never Executor)

### Files

- `lib/agents/planner.ts` — Planner interface
- `lib/agents/planners/deterministic.ts` — Deterministic baseline
- `lib/agents/planners/llm.ts` — Optional LLM planner (disabled by default)
- `lib/agents/validate-proposed-plan.ts` — Plan validation (≤30 steps, scopes, degraded mode, hash, no unsafe actions)
- `lib/execution/plan/plan-engine.ts` — Integrates planner; fallback to `computeExecutionPlan` on invalid proposal

### Behavior

- Agents **propose** plans; kernel approves; execution engine executes. Planner never triggers execution.
- Invalid proposals → fallback to safe plan and **feed event**: "Proposed plan rejected — using safe plan." (recorded in sidecar execute when `plannerMetadata.rejectionReason` is set)
- Planner metadata stored on runs (`planner_name`, `planner_version`, `plan_source`, `rejectionReason` when applicable)

### Tests

```bash
npm test -- tests/agents/
```

---

## Section 4 — Solo Experience

- After pairing: safe scopes auto-enabled; user sees: "System is ready to execute safe steps. Choose a subject to begin."
- Subject suggestion: provider-aware fingerprinting, strict PII stripping, stable fingerprints
- Manual login loop: user logs in → Continue → retry safely
- Mobile console aligned with extension behavior; no org IDs, tokens, or internal identifiers shown

---

## Section 5 — Enterprise Defensibility

- **Policy packs**: Safe Only, Safe + Ticket Hygiene, Safe + Metadata (scopes + budgets)
- **Exports**: run trail, references, planner metadata; always redacted
- API: `POST /api/org/[id]/execution/settings/policy-preset`

---

## Section 6 — Standard Dominance

- `/.well-known/executionos` schemas: trust decision, run trail, compatibility snapshot
- `/api/public/reproduce` verifies reference, canonical rules, compatibility, signatures; cacheable

---

## Section 7 — Adoption & UX (Calm Infrastructure Design)

### What Changed

- **Trust Kernel**: Decision codes refined to `allowed_non_destructive` and `allowed_full` (no single `allowed`).
- **Calm language module**: `lib/ux/calm-language.ts`
  - `CALM_TERMS`: automated→completed, AI decided→system confirmed, workflow→process, agent→operator, task→outcome, dashboard→status, etc.
  - `calmText(text)` for user-facing strings
  - `CALM_STATEMENTS`: ready, completed, proposedPlanRejected, runSafeSteps, activity, noActivityYet, systemsAgree, etc.
- **UI copy**:
  - Connectors: "Connect once. Run processes from here." (status view, no "workflows automatically")
  - Mobile: uses `CALM_STATEMENTS` for Run safe steps, Run next, Activity, No activity yet
  - Feed tab: "No activity yet." (no "No events")
- **Proposed plan rejected**: When agent proposal is invalid, sidecar execute records feed event with `CALM_STATEMENTS.proposedPlanRejected` ("Proposed plan rejected — using safe plan.").
- **Docs**: `docs/CALM_INFRASTRUCTURE_DESIGN.md` — principles, language map, success condition.

### Rules

- **No**: dashboards, charts, gradients, gamification, activity noise, badges in product framing
- **Yes**: plain language — what happened, what to do, who is responsible
- Every page should feel like a **verification document**, not a control panel

### Manual Verification

1. Connectors page: heading/tagline uses "processes" and "status" language
2. Mobile/extension: labels use "Run safe steps", "Activity", "No activity yet"
3. Feed empty state: "No activity yet."
4. Trigger plan rejection (e.g. disallowed action in proposal) → feed shows "Proposed plan rejected — using safe plan."

---

## Section 8 — Success Condition

A new user should:

1. Install extension  
2. Click pair  
3. Bind subject  
4. Click run  

And intuitively understand: **"The systems now agree on what happened."**

No training. No feature explanation.

---

## Test Commands

```bash
# Trust Kernel (all decision paths)
npm test -- tests/kernel/trust-kernel.test.ts

# Agent planners and plan validation
npm test -- tests/agents/
```

---

## Self-Explaining System Layer

ExecutionOS communicates intent and responsibility through behavior. Every observable action answers: what happened, why, what will happen next, who is responsible.

### Files

- `lib/explanation/reason-translator.ts` — Maps decision codes to human statements (≤140 chars, no AI terms)
- `lib/explanation/outcome-predictor.ts` — Deterministic next-state descriptions from OperationalState + decision
- `lib/explanation/responsibility.ts` — Attribution: user | external_system | executionos | shared_agreement
- `lib/explanation/types.ts` — Unified `Explanation { what, why, next, responsibility }`
- `lib/explanation/index.ts` — `explainExecution`, `explainExecutionWithCodes`
- `docs/SELF_EXPLAINING_SYSTEM.md` — Documentation

### Integration

- **Sidecar execute**: All responses include `reason_code`, `reason_statement`, `explanation`.
- **Feed** (org execution feed): Each event enriched with `reason_code`, `reason_statement`.
- **Diagnose**: Returns full `explanation` with reason codes.
- **Verify** (event): Response body includes `explanation`.

### Tests

```bash
npm test -- tests/explanation/
```

---

## Trust Acceleration Loop

Progressively reduces user attention as reliability increases. Behavioral only — no settings or toggles.

### Files

- `lib/attention/attention-level.ts` — Computes level (observe/assist/rely/delegate) from compatibility mode, conflict rate, temporal stability, reference confirmations
- `lib/attention/attention-policy.ts` — Defines UI behavior per level (feed verbosity, explanation collapse, next step prominence)
- `lib/attention/interruptions.ts` — Conditions that must surface (user action, conflict, safety pause, external disagreement)
- `docs/TRUST_ACCELERATION_LOOP.md` — Documentation

### Integration

- **Feed** (`app/api/org/[id]/execution/feed/route.ts`): Filters events by attention level (observe: all, assist: important, rely: changes, delegate: interruptions only)
- **Verify Page** (`app/verify/event/[executionEventId]/page.tsx`): Adapts explanation detail (observe: detailed, assist: summarized, rely: short, delegate: confirmation only)

### Tests

```bash
npm test -- tests/attention/
```

---

## Summary of Key Files

| Area              | Files |
|-------------------|--------|
| Trust Kernel      | `lib/kernel/trust-kernel.ts`, `tests/kernel/trust-kernel.test.ts` |
| Calm language      | `lib/ux/calm-language.ts`, `docs/CALM_INFRASTRUCTURE_DESIGN.md` |
| Agent planners     | `lib/agents/planner.ts`, `lib/agents/planners/*`, `lib/agents/validate-proposed-plan.ts` |
| Plan rejection feed| `app/api/sidecar/execute/route.ts` (recordFeedEvent when `plannerMetadata.rejectionReason`) |
| UI calm copy       | `components/connectors/connectors-dashboard.tsx`, `app/public/mobile/page.tsx`, `app/org/[id]/integrations/execution/feed-tab.tsx` |
| Self-Explaining    | `lib/explanation/*.ts`, `tests/explanation/*.test.ts`, `docs/SELF_EXPLAINING_SYSTEM.md` |
| Trust Acceleration | `lib/attention/*.ts`, `tests/attention/*.test.ts`, `docs/TRUST_ACCELERATION_LOOP.md` |
