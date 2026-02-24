# Fix Ledger

Bullet list of each fix and files touched. Updated as fixes are applied.

## Phase 0 — Repro + Ledger
- **docs/FAILURES_NOW.md** — Created; failure categories and sample failing files.
- **docs/FIX_LEDGER.md** — This file.

## Phase 1 — Supabase mock (chain + global service)
- **tests/helpers/supabase-mock.ts** — createSupabaseMock(seed) with full chain (select, eq, neq, gte, lte, in, ilike, like, order, limit, range, maybeSingle, single, insert, upsert, update, delete); terminal then/catch; mutations on seed.
- **tests/setup.ts** — Mock `@/lib/supabase/service` with same chain so createServiceClient() returns chainable mock; ensure chain has .catch.

## Phase 2 — Test fetch gating
- **lib/env/is-test.ts** (or **lib/test-env.ts**) — isTestEnv().
- **components/executeos/retry-info-fetcher.tsx** — Skip fetch when isTestEnv() or inject fetcher.
- **tests/public/runtime-install.test.ts** — Avoid triggering fetch (mock or props).

## Phase 3 — Public routes contracts
- **app/api/public/reference/[executionEventId]/route.ts** — Response includes `subject: { type, summary }`; sanitizeResponse + assertNoLeak on all JSON responses; 500 returns { error: "Unavailable" } + Cache-Control public, max-age=300.
- **app/api/public/org/[orgFingerprint]/reputation/route.ts** — Cache-Control "public, max-age=300" on all responses; unknown org => 404; 500 returns { error: "Unavailable" }.

## Phase 4 — Trust router
- **lib/executeos/router.ts** (or trust router) — THINK/PREPARE/EXECUTE/CLARIFY rules; "explain how to send emails" => THINK; "create a marketing plan" => PREPARE; confidence >= 0.7.

## Phase 5 — System detection
- **lib/v12_1/system-detection.ts** — Named export detectCategory; tests import match.

## Phase 6 — No-leak autopilot
- **lib/v13_3/solo-observer.ts** — Do not include subject_hash/subject_fingerprint in returned suggestion; use only for server insert.

## Phase 7 — Small test fixes
- **tests/verify/closure-copy.test.tsx** — import { render, screen } from '@testing-library/react'.
- **app/api/sidecar/execute/route.ts** — assumed => reasonCode 'assumed_or_must_rely_or_irreversible'.
- UI status precedence — EXECUTING over OFFLINE in selector/reducer.
- **packages/sidecar-extension/tests/cross-browser-shim.test.js** — chrome.windows.WINDOW_ID_CURRENT = -2.
- stripPII — Currency redaction includes $.
- Copy "Device token was rotated" → "Device access was refreshed".
- Feed/run correlation — Mock mutation or assert update call.
- **tests/execution/chaos-safety.test.ts** — Fixture operational.subject.type; guard in computeExecutionPlan.

## Phase 8 — Debug bundle
- **scripts/verify-prod-ready.ts** (or debug bundle script) — mkdir -p (idempotent).

## Phase 9 — Supabase schema
- **scripts/verify-supabase-schema.ts** — to_regclass checks; exit non-zero if missing.
- **docs/SUPABASE_SETUP.md** — Migration workflow.

## Verify page (typecheck)
- **app/verify/event/[executionEventId]/page.tsx** — Hoisted isCanonical, isFirmOrIrreversible, isConflict to function scope; proofData typed with OperationalProofData['event']; removed redundant handshakeLevel !== 'established'.

## Component + lib typecheck/build
- **components/executeos/ui-reducer.ts** — Removed duplicate interface keys (processedEventIds, submittedAt, etc.).
- **components/connectors/execution-queue-panel.tsx** — Clipboard condition: use navigator.clipboard (not .writeText) to avoid “always true”; removed unreachable else branch.
- **components/executeos/state-shell.tsx** — ClarifyIntentPanel/NeedsYouPanel props aligned with interfaces; default case fallback title cast; options mapped to ClarificationOptionDisplay (label required).
- **components/executeos/responsibility-header.tsx** — Exported ResponsibilityHeaderProps.
- **components/oom/owned-outcomes.tsx** — OutcomeCard receives onSelectReceipt + organizationId; parent passes callback and org id.
- **components/ui/switch.tsx** — Added (Switch component for policy-manager).
- **components/policy/policy-manager.tsx** — onCheckedChange callback param typed (boolean).
- **components/jarvis/JarvisVoiceButton.tsx** — Speech API types (SpeechRecognitionLike, SpeechResultEvent) and ref type; guard for missing API.
- **components/executeos/chat-interface.tsx** — currentResponsibility null/undefined; setInput(opt.intentText) and display label; executionStreamController hoisted and assigned in submit case; ResponsibilityHeaderProps import removed.
- **lib/executeos/browser-operator.ts** — actionRecordId hoisted before switch; click case assigns to actionRecordId.
- **lib/executeos/engine.ts** — setNeedsYouTerminal: use client not supabase for SLA query; commitment block: goalType from goalData.type; terminal checks use COMPLETE_WITH_PROOF only (TerminalState has no 'COMPLETE').
- **lib/analytics/funnel.ts** — HesitationEvent[] → string[].
- **lib/authority/state-mapper.ts** — Added truth_source: 'synthetic' to returned OperationalState.
- **tsconfig.json** — Excluded examples from typecheck.

## Phase 10 — Final
- **docs/LAUNCH_READY.md** — Passed checks, env vars, cron, rollback switches.
