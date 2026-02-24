# Production Fix Ledger

OpenHeab (ExecutionOS) — failure clusters, root causes, patches, acceptance.

## Baseline (Phase 0)

| Cluster | Root cause | Patch / location | Acceptance |
|--------|------------|------------------|------------|
| Typecheck | `executionos-master` TS syntax errors; operator-loop `subject_fingerprint` string \| undefined | Fix operator-loop fallback `??`; exclude or fix executionos-master if out of scope | `npm run typecheck` passes for main app |
| Build | operator-loop type: subjectFingerprint can be undefined | Use `?? \`solo\|billing\|${orgId}\`` so type is string | `npm run build` passes |
| Supabase mock | Chaining: `.eq().eq`, `.order`, `.from` not a function in some tests | Phase 1: createQueryBuilder + createSupabaseMock({ tables }) with full chain | Tests using mock no longer throw .eq/.order/.from |
| fetch/network | Tests trigger real fetch; setup blocks with "Real network calls are disabled" | Phase 6: inject fetcher or gate by NODE_ENV/test; allowlist in setup.ts | No real fetch in tests |
| Router/mode | THINK/PREPARE/EXECUTE/CLARIFY misrouted | Phase 3: deterministic rules + confidence; task-filter content/planning precedence | mode-lock + router-regression pass; wrong-mode &lt; 0.5% |
| Public API | Missing headers (Cache-Control, Content-Type); 404 behavior; subject in reference | Phase 2: reference + reputation routes; assertNoLeak | protocol-gravity + reputation pass |
| detectCategory | Not a function (export) | Phase 4: lib/v12_1/system-detection.ts named export | v12_1/system-detection tests pass |
| No-leak | subject_hash in suggestion objects | Phase 5: UI-safe suggestion type; solo-observer + operator-loop | no-leak-autopilot passes |
| Sidecar | reasonCode enum; chrome.windows.WINDOW_ID_CURRENT; stripPII currency | Phase 7: API reasonCode; mock chrome; stripPII $ → [REDACTED] | sidecar tests pass |
| Redaction | "token" word false positive | Phase 8: narrow pattern or copy "Device access was refreshed" | diagnose-priority-and-redaction passes |
| Feed correlation | Mock not updating; test expects defined | Phase 9: harness or assert correlation attempt | feed-run-guarantee-correlation passes |
| computeExecutionPlan | operational.subject undefined in fixture; unhandled rejection | Phase 10: fixture + defensive guard in plan-engine | chaos-safety passes; no unhandled |
| Always-on | Multi-plane (Chrome/Desktop/Mobile/Cloud) | Phase 11: cron loops, health v11, docs/ALWAYS_ON_DESKTOP.md | Cron + health documented |
| UX Jarvis | Default /app/jarvis; one next step; autopilot toggle | Phase 12: routing, copy, toggle surface | Solo flow &lt; 60s |
| Release | mkdir exists; CI gates | Phase 13: idempotent mkdir; build/typecheck/test/lint | All green |

---

## Phase 1 — Supabase test mock

- **createQueryBuilder(initialData)** — chainable select, eq, neq, gte, lte, ilike, in, order, limit, range, maybeSingle, single, insert, upsert, update, delete; terminal return Promise.
- **createSupabaseMock({ tables })** — from(tableName) returns builder seeded with tables[tableName].
- Replace ad-hoc mocks with unified mock where applicable.
- **Files:** `tests/helpers/supabase-mock.ts`

---

## Phase 2 — Public API contracts

- GET `/api/public/reference/[id]`: include `subject: { type, fingerprint? (public-safe), summary }`; assertNoLeak.
- GET `/api/public/org/[orgFingerprint]/reputation`: Cache-Control `public, max-age=300`; 404 for unknown org; Content-Type application/json.
- **Files:** reference route; reputation route; protocol-gravity + reputation tests.

---

## Phase 3 — Router mode classification

- Deterministic: THINK (analysis/explain/…); PREPARE (planning/structure/…); EXECUTE (explicit do/send/apply with context); CLARIFY (missing who/where/time).
- Confidence &gt; 0.7 for high-confidence THINK/PREPARE.
- "explain how to send emails" → THINK.
- **Files:** lib/executeos/task-filter.ts; lib/executeos/router.ts; trust tests.

---

## Phase 4 — detectCategory export

- `export function detectCategory(text: string): SystemCategory | null` in lib/v12_1/system-detection.ts.
- **Files:** lib/v12_1/system-detection.ts; tests/v12_1/system-detection.test.ts.

---

## Phase 5 — No-leak suggestion shapes

- Suggestion objects to UI: no subject_hash, no subject_fingerprint.
- UI-safe: type, subject_type, action_family, summary, severity, reason_code.
- **Files:** lib/v13_3/solo-observer.ts; operator-loop (compute subject_hash server-side only).

---

## Phase 6 — No real fetch in tests

- Gate fetch in components (isTest() or injected fetcher); allowlist in setup.
- **Files:** tests/helpers/setup.ts; retry-info-fetcher; runtime-install test.

---

## Phase 7 — Sidecar contract

- reasonCode `assumed_or_must_rely_or_irreversible` when assumed; chrome.windows.WINDOW_ID_CURRENT in mock; stripPII currency.
- **Files:** sidecar execute route; cross-browser-shim test; stripPII util.

---

## Phase 8 — Redaction "token"

- Avoid literal "token" in user copy or narrow secret pattern.
- **Files:** redaction test or copy "Device access was refreshed".

---

## Phase 9 — Feed correlation

- Test: simulate DB update or assert correlation attempt (spy).
- **Files:** feed-run-guarantee-correlation test.

---

## Phase 10 — computeExecutionPlan fixture + guard

- Fixture: operational.subject.type defined.
- Guard in plan-engine: throw typed error if subject missing (fail-closed); do not change routeExecutionPlan.
- **Files:** chaos-safety fixture; lib/plan-engine or computeExecutionPlan.

---

## Phase 11 — Always-on

- Cron: operator-loop, routine-loop, template-quality, pack-trending.
- Health v11: strict_mode_status, circuits, template_disabled_count, routine stats, solo_autofix, exposure %, anomaly, pack funnel.
- docs/ALWAYS_ON_DESKTOP.md stub.
- **Files:** app/api/cron/*; app/api/internal/health/v11; docs.

---

## Phase 12 — UX Jarvis

- /app/jarvis default for solo; timeline; connect prompts; one-tap approvals; autopilot toggle.
- **Files:** app routing; Jarvis components; approval_mode defaults.

---

## Phase 13 — Release

- Debug bundle mkdir idempotent; npm run build/typecheck/test pass; CI gates.
- **Files:** script for debug bundle; CI config.

---

## Invariant checks (unchanged)

- routeExecutionPlan() not modified; all execution via it only.
- Guardian/budgets/scopes/drift/clearing not weakened.
- No plan.steps, payloads, tokens, org_id, subject_hash, subject_fingerprint in public/UI.
- Browser: selector registry + domain allowlist only.
- Runtime: allowlisted commands only.
- Fail-closed; no stack trace leak.
- Tests: mocks only; no real Supabase/fetch.
