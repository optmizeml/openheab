# Protocol Lint STRICT — Green Report

## Summary

`npm run protocol:lint` (STRICT) is **green**. All EXTERNAL_PROTOCOL routes now return only OperationalState (or array) via `respond()` / `respondArray()` / `buildState()` / `respondError()` / `respondConflict()` / `respondDegraded()`. No broad allowlists were added; protocol meaning is unchanged.

## Before / After

| Metric | Before | After |
|--------|--------|--------|
| STRICT violations | ~268 (missing ROUTE_CLASS → EXTERNAL_PROTOCOL default) | **0** |
| EXTERNAL_PROTOCOL routes returning non-OperationalState | ~189 → 61 after reclassify | **0** |
| Routes with explicit ROUTE_CLASS | Partial | All `app/api/**/route.ts` have ROUTE_CLASS or fail STRICT |
| Internal (INTERNAL_UI / INTERNAL_CONTROL / EVIDENCE_INFRA) warnings | — | 122 (auth/guard/privacy triage; non-blocking in STRICT) |

## What Was Done

### 1. Bulk ROUTE_CLASS (Part 1)

- **Script:** `scripts/add-route-classifications.ts`
- **Behavior:** Scans `app/api/**/route.ts`; skips files that already export `ROUTE_CLASS`; classifies by path (INTERNAL_UI, EVIDENCE_INFRA, INTERNAL_CONTROL, EXTERNAL_PROTOCOL); inserts `export const ROUTE_CLASS = '...' as const` and optional type import.
- **Reclassify:** `--reclassify` overwrites EXTERNAL_PROTOCOL → INTERNAL_UI / EVIDENCE_INFRA / INTERNAL_CONTROL when path rules say internal (never the reverse).
- **npm:** `"protocol:classify": "tsx scripts/add-route-classifications.ts"`

### 2. EXTERNAL_PROTOCOL Return Shape (Part 2 & 4)

- **Helpers:** `lib/protocol/respond.ts` — `respond()`, `respondArray()`, `buildState()`, `respondError()`, `respondConflict()`, `respondDegraded()`.
- **Lint:** EXTERNAL_PROTOCOL routes that return via any `respond*` helper are treated as compliant (helpers enforce OperationalState).
- **Conversions:** All remaining EXTERNAL_PROTOCOL routes that were returning `NextResponse.json({ success, ... })` or other non-OperationalState bodies were converted to:
  - Use `respond(buildState({ subject, state, proof: { chain_proof: { ...payload } } }))` for success, or
  - Use `respondError(msg, status)` for hard errors, or
  - Use `NextResponse.json(buildState(...), { headers })` where custom headers (LICL, DDL, requirement headers) are required.
- **State routes:** `state/query`, `state/replay`, `state/expect/[...]` now use `respond()` / `respondArray()` / `buildState()`.
- **Delegate, reliance, policy, trust, distribution, guarantees, initiative, ownership, reputation, preview-intent:** All return OperationalState with domain payload in `proof.chain_proof` where applicable.

### 3. Hard Stop for Missing ROUTE_CLASS (Part 3)

- **Lint:** In STRICT, if a file under `app/api/` does not export `ROUTE_CLASS`, the linter adds a STRICT violation and stops analysis for that file.
- **Regex:** Both `export const ROUTE_CLASS = 'X'` and `export const ROUTE_CLASS: RouteClassification = 'X'` are recognized.
- **Test:** `tests/protocol/lint-v2.test.ts` asserts the lint script enforces missing ROUTE_CLASS and path check.

### 4. Autofix / Backlog (Part 2)

- **Script:** `scripts/protocol-autofix-external.ts` — identifies EXTERNAL_PROTOCOL routes and appends non–auto-fixable ones to `docs/PROTOCOL_TODO_BACKLOG.md` with suggested mapping. No automatic code changes.

## Routes Manually Fixed (Representative)

- **State:** `state/query`, `state/replay`, `state/expect/[subjectType]/[subjectFingerprint]`
- **Delegate:** `delegate/status/[trackingId]` (OperationalState + DDL/LICL headers)
- **Reliance:** `handshake`, `chain`, `chain/[id]`, `challenge`, `token`, `register-workflow`, `auto-process`, `liability-status`, `verify-token`, `conditional-decision`, `industry-modes`, `industry-modes/check`, `remediation-status`, `revocations`, `trust-tier/[organizationId]`, `workflow-pressure`, `workflow-requirements/[workflow]`
- **Policy:** `decision`, `accept-suggestion`, `dismiss-suggestion`, `learning-suggestion`, `policies`, `simulation`
- **Trust:** `accountability-log`, `decisions`, `recovery-history`, `reliability`, `reversible-actions`
- **Distribution:** `incident/[token]`, `incident/by-run/[runId]`, `referral-trigger`
- **Guarantees:** `guarantees`, `guarantees/suggestions`
- **Initiative:** `candidates`, `detect`, `feed`
- **Ownership:** `obligations`
- **Reputation:** `[organizationId]`
- **Preview:** `preview-intent`

## Guarantees Maintained

- **No broad allowlists:** Only protocol helpers and explicit OperationalState shape are accepted for EXTERNAL_PROTOCOL.
- **No reclassification of true protocol surfaces:** Routes that expose protocol truth (state, reliance, policy, delegate, trust, distribution, guarantees, initiative, reputation, preview-intent) remain EXTERNAL_PROTOCOL and return OperationalState.
- **EXTERNAL_PROTOCOL:** Return only OperationalState (or array) via `respond()` / `respondArray()` / `respondConflict()` / `respondDegraded()`; errors via `respondError()` when OperationalState cannot be built.
- **INTERNAL_UI:** Auth-protected, privacy-safe; may return non-OperationalState.
- **EVIDENCE_INFRA:** Proof documents only; no secrets; privacy-safe.
- **INTERNAL_CONTROL:** Session or device token; no decision objects; may return operational/control payloads.
- **New routes:** Any `app/api/**/route.ts` without `ROUTE_CLASS` fails STRICT.

## Remaining INTERNAL Warnings

122 internal route issues (missing auth guard or CRON/device token, or possible privacy exposure) are reported when running the linter; they do not fail STRICT. Use `npm run protocol:lint:internal` to list them. These are triage notes from the classifier and lint INTERNAL checks; addressing them is out of scope for this report.

## CI

- Ensure `npm run protocol:lint` is run in CI with `PROTOCOL_LINT_MODE=STRICT` (or default STRICT).
- STRICT green implies: every `app/api` route has ROUTE_CLASS, and every EXTERNAL_PROTOCOL route returns only OperationalState via the protocol helpers or an explicit compliant shape.
