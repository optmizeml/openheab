# V13.10 — One Runtime Lock

Single-runtime hardening: all execution goes through `safeExecute()`; only `safeExecute` calls `routeExecutionPlan()`.

## Invariants

- **Execution:** No direct calls to `routeExecutionPlan()` outside `lib/execution/safe-execute.ts`. All production execution paths use `safeExecute(input, { supabase, circuitKey })`.
- **Guardian / budgets / scopes / drift / clearing / circuit breakers / anomaly / rollout:** Not weakened. Existing guards remain; `safeExecute` is called after those checks where they exist.
- **Public responses:** `sanitizeResponse` + `assertNoLeak` where applicable.
- **No cookies() at module scope;** no Supabase builder `.catch()` usage in routes.
- **No new execution entry points.** All execution flows through `safeExecute()`.

## Call sites migrated (routeExecutionPlan → safeExecute)

- `app/api/cron/operator-loop/route.ts`
- `app/api/cron/routine-loop/route.ts`
- `app/api/org/[id]/operator/approvals/[approvalId]/approve/route.ts` (all approval execution paths)
- `app/api/sidecar/execute/route.ts`
- `app/api/mobile/execute/route.ts`
- `app/api/agent/execute/route.ts`
- `app/api/cron/autopilot/route.ts`
- `app/api/cron/delegated-completion/route.ts`
- `app/api/operator/command/route.ts` (via pipeline)
- `lib/operator/v11-command-pipeline.ts`
- `lib/v10/approval-auto-retry.ts`
- `lib/runtime/v11-runtime-node.ts`
- `lib/reality/repair-orchestrator.ts`
- `lib/browser/v11-browser-engine.ts`

## Remaining routeExecutionPlan usage

- **Definition:** `lib/execution/router.ts` — `routeExecutionPlan()` implementation.
- **Single caller:** `lib/execution/safe-execute.ts` — calls `routeExecutionPlan(input)` inside `safeExecute()`.
- **Tests:** Release/contract tests (e.g. `tests/release/rc-v1.9/*`, `idempotency-cross-plane.test.ts`) may still call `routeExecutionPlan` for router behavior; production code does not.

## Launch / verification commands

```bash
npm run db:verify    # if applicable
npm run build
npm run test:launch
npm run test:core    # no-cookies, trust, jarvis-v13_9, v13_8
npm run smoke        # production-real smoke (stream 401/403, trending <2s, optional SSE)
```

## Deliverables

- **Phase 0:** `test:core` script; baseline build + test:launch.
- **Phase 1:** All production `routeExecutionPlan` call sites migrated to `safeExecute`.
- **Phase 2:** `SafeExecuteResult` shape; `correlateFeedWithExecution` in `lib/execution/correlation.ts`; `tests/execution/safe-execute-correlation.test.ts`.
- **Phase 3:** Intent-engine `scoreIntent()` as single mode source in `lib/executeos/router.ts`; `tests/trust/intent-engine-integration.test.ts`.
- **Phase 4:** Jarvis SSE + `JarvisStreamClient`; context memory; `pushIntent`/`pushOutcome` in command flow; `tests/jarvis-v13_10/stream-wiring.test.ts`.
- **Phase 5:** `app/api/cron/orchestrator/route.ts`; `tests/cron/orchestrator-no-cookies.test.ts`.
- **Phase 6:** Smoke script: stream 401/403 without auth, trending &lt;2s, optional SMOKE_TOKEN/SMOKE_ORG_ID SSE.
- **Phase 7:** This lock document.
