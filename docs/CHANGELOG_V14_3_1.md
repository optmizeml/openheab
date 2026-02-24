# Changelog — V14.3.1 (Ship hardening)

Final ship-hardening pass: test runner single-process for trust shard, launch gate green, docs and checklists.

---

## Test runner (V14.3.1)

- **C2 (trust) truly single-process:** When `noThreads === true` or on retry, the shard runner no longer passes `--pool` and deletes `VITEST_POOL` for the child. Args: `--maxWorkers=1`, `--minWorkers=1`, `--no-file-parallelism`, `--sequence.concurrent=false`, `--isolate`.
- **Retry:** One automatic retry when stdout/stderr contains "Worker exited unexpectedly", "Worker terminated due to reaching memory limit", or "ERR_WORKER_OUT_OF_MEMORY", or when exit code is 137, 134, or 143. Retry uses the same strict single-process flags.
- **Per-shard summary:** Each shard prints elapsed time and exit code at the end.
- **Contract test:** `tests/build/shard-runner-contract.test.ts` asserts C2 has `noThreads` and no pool, LAUNCH_SHARDS is A,B,C1,C2,D,E, and the runner file has no `cookies()` at module scope.

---

## Launch gate

- **Shards:** LAUNCH_SHARDS = A, B, C1, C2, D, E. Shard A includes `no-cookies-at-import`, `shard-runner-contract`, security-global-sweep, safe-execute-correlation, orchestrator-no-cookies.
- **Pricing/Enterprise:** `tests/ui/pricing-enterprise.test.tsx` checks Enterprise CTA uses ENTERPRISE_BOOK_URL (or NEXT_PUBLIC_ENTERPRISE_BOOK_URL) and no technical copy.

---

## Docs

- **LAUNCH_READY.md:** Env vars, exact commands, Go/No-Go table, SKIP_SMOKE / SKIP_DB_VERIFY, sharding and C2 single-process notes.
- **POST_LAUNCH_CHECKLIST.md:** Cron schedulers, smoke endpoints, rollback/kill switches, monitoring endpoints.
- **CHANGELOG_V14_3_1.md:** This summary.

---

## Non-negotiables (unchanged)

- `routeExecutionPlan()` unchanged. Execution only via `safeExecute()`.
- Guardian, budgets, scopes, drift, clearing, circuit, anomaly, rollout unchanged.
- Public/assist: `sanitizeResponse` + `assertNoLeak`; no cookies at module scope.
