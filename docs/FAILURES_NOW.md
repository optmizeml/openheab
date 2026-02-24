# Failures Now

Captured at start of production-green run. First N lines of each failure category.

## Build (first 40 lines of failure)

Build runs `next build`; fails during "Linting and checking validity of types".

```
info  - Need to disable some ESLint rules? Learn more here: https://nextjs.org/docs/basic-features/eslint#disabling-rules
Failed to compile.

./lib/autonomous/access-recovery.ts:31:15
Type error: Property 'browserOperator' does not exist on type 'typeof import("/Users/junior/loveable to cursor/lib/executeos/browser-operator")'.

  29 |   for (const domain of alternates.slice(0, 3)) {
  30 |     try {
> 31 |       const { browserOperator } = await import('@/lib/executeos/browser-operator')
     |               ^
  32 |       await browserOperator.navigate(`https://${domain}`, { waitFor: 'networkidle', timeout: 10000 })
  33 |       await new Promise((resolve) => setTimeout(resolve, 2000))
  34 |       return true
```

## Typecheck (first 80 lines — top files)

`npm run typecheck` (tsc --noEmit) reports hundreds of errors. Summary by file:

```
lib/autonomous/access-recovery.ts(31,15): error TS2339: Property 'browserOperator' does not exist on type 'typeof import(".../lib/executeos/browser-operator")'.
lib/autonomous/access-recovery.ts(67,7): error TS2353: Object literal may only specify known properties, and 'description' does not exist in type ...
lib/autonomous/access-recovery.ts(93,7): error TS2353: Object literal ... 'description' does not exist ...
lib/autonomous/auth-playbooks.ts(125,18): error TS2304: Cannot find name 'AuthSurfaceType'.
lib/autonomous/case-orchestrator.ts(109,13): error TS2339: Property 'browserOperator' does not exist ...
lib/autonomous/device-memory.ts(18,38): error TS2339: Property 'deviceMemory' does not exist on type 'Navigator'.
lib/autonomous/login-completion.ts(144,13): error TS2339: Property 'browserOperator' does not exist ...
lib/autonomous/login-exploration.ts(39,13): error TS2339: Property 'browserOperator' does not exist ...
lib/autonomous/presence-initialization.ts(7,10): error TS2305: Module '"./access-recovery"' has no exported member 'getOrCreateIdentityPresence'.
lib/autonomous/presence-initialization.ts(8,10): error TS2724: '"./device-memory"' has no exported member named 'getOrCreateDeviceFingerprint'.
lib/autonomous/presence-initialization.ts(8,40): error TS2305: Module '"./device-memory"' has no exported member 'markFingerprintTrusted'.
lib/autonomous/session-renewal.ts(95,13): error TS2339: Property 'browserOperator' does not exist ...
lib/autonomous/skill-store.ts(120,41): error TS2339: Property 'targets' does not exist on type 'never'.
lib/autonomous/skill-store.ts(123,32): error TS2345: Argument of type 'any' is not assignable to parameter of type 'never'.
lib/billing/stripe-adapter.ts(13,3): error TS2322: Type '"2024-11-20.acacia"' is not assignable to type '"2023-10-16"'.
lib/browser/v11-browser-engine.ts(88,5): error TS2353: ... 'subject' does not exist in type ...
lib/browser/v11-browser-engine.ts(102,5): error TS2740: Type 'Promise<OperationalState | null>' is missing the following properties ...
lib/causality/engine.ts(112,5): error TS2551: Property 'catch' does not exist on type 'PostgrestFilterBuilder<...>'.
lib/causality/engine.ts(170,107): error TS2551: Property 'catch' does not exist ...
lib/clearing/aha-wiring.ts(65,6): error TS2551: Property 'catch' does not exist ...
lib/clearing/aha-wiring.ts(90,6): error TS2551: Property 'catch' does not exist ...
lib/clearing/aha-wiring.ts(121,6): error TS2551: Property 'catch' does not exist ...
lib/collective/global-signal.ts(117,58): error TS2339: Property 'confidence' does not exist ...
lib/collective/pattern-aggregation.ts(223,73): error TS2339: Property 'average_lead_time_days' does not exist ...
lib/collective/preemptive-strategies.ts(91,46): error TS2345: Argument of type 'string' is not assignable to parameter of type 'GoalType'.
lib/commitment/continuity-watcher.ts(39,11): error TS2322: Type 'CommitmentCategory' is not assignable to type 'OperationCategory | undefined'.
lib/commitment/vendor-accountability.ts(108,46): error TS2345: Argument of type 'string' is not assignable to parameter of type 'GoalType'.
lib/compatibility/compute.ts(193,5): error TS2367: This comparison appears to be unintentional because the types '"normal"' and '"degraded"' have no overlap.
lib/compatibility/compute.ts(194,5): error TS2367: ... '"normal"' and '"unsafe"' have no overlap.
lib/compatibility/compute.ts(195,5): error TS2367: ... '"normal"' and '"halted"' have no overlap.
... (many more in lib/connectors, lib/convergence, lib/coordination, lib/economic, lib/executeos, lib/execution, etc.)
```

## First failing test (first 40 lines)

Vitest: `npm test -- --run`. First failure:

```
 RUN  v1.6.1 /Users/junior/loveable to cursor

 ✓ tests/audio-processing.test.ts  (8 tests) 6ms
 ❯ tests/team-workspaces-handoffs.test.ts  (14 tests | 1 failed) 17ms
   ❯ tests/team-workspaces-handoffs.test.ts > Team Workspaces + Handoffs > Approval Chains > should reject request when any approver rejects
     → expected 0 to be greater than 0
```

Additional early failures:
- tests/trust/task-filter.test.ts: "develop a strategic plan for entering new markets" -> PREPARE, expected THINK
- tests/judgment.test.ts: 3 failed (reputational risk, technical jargon, disproportionate complexity)
- tests/execution-queue.test.ts: Concurrency Limits - expected 10 to be 3
- tests/user-model.test.ts: 2 failed (correction frequency, decisiveness)
- tests/secrets-vault-policy.test.ts: 8 failed (Invalid key length, etc.)

Note: Use `npm test -- --run` (Vitest does not support --runInBand).
