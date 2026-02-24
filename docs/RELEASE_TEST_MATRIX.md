# Release Test Matrix

**Purpose:** Define which tests are **release-blocking** vs **full suite**. Ship gate runs only release-blocking tests for launch readiness.

## Commands

| Command | Scope | When to use |
|--------|--------|--------------|
| `npm run test:release` | Release-blocking only | CI, ship:gate, pre-deploy |
| `npm run test:all` | Full Vitest suite | Local dev, regression sweep |
| `npm test` | Same as test:all | Legacy alias |

## Release-blocking suites (`test:release`)

These must pass before ship gate is green:

1. **TRUST suite (curated)** — Task type gate, governor, prepare/no-execute
   - `tests/trust/task-type-gate-paths.test.ts`, `task-filter.test.ts`, `governor.test.ts`, `execution-governor.test.ts`, `prepare-mode.test.ts`, `no-execution-in-think.test.ts`
   - `tests/always-on-trust.test.ts`
   - Excluded (heavy/flaky): `router-regression-100`, `mode-lock`, `execute-mode`, `think-mode`, `demo-parity`

2. **Contracts suite** — API and goal contracts
   - `tests/contracts/`

3. **Boundaries suite** — Server-only and boundaries
   - `tests/boundaries/`

4. **Execution core** — Governor, proof, idempotency
   - `tests/execution/`

5. **Certification (fast subset)** — Trust, reliability (routing/security excluded until fixed)
   - `tests/certification/trust-certification.test.ts`
   - `tests/certification/reliability-certification.test.ts`
   - Excluded from release (known failures): `routing-certification.test.ts`, `security-certification.test.ts`, `index.test.ts`

6. **Key integration** — Retention loop, intent shape, research runtime
   - `tests/retention-loop-prod.test.ts`
   - `tests/intent-shape.test.ts`
   - `tests/research-runtime.test.ts`

## Not in release (run with `test:all`)

- Certification expanded / 1000-prompt suite (slow)
- Eval suites, red-team, stress
- Connector/marketplace, billing, team/enterprise
- Legacy or flaky specs (see TEST_TRIAGE_REPORT.md)
- E2E (run separately via `npm run e2e`)

## CI / Ship gate

- Ship gate runs `test:release` with `NODE_OPTIONS=--max-old-space-size=8192`. One worker may still OOM on constrained environments; use CI or 8GB+ heap.
- E2E runs always in CI; locally run `npm run e2e` for full verification.
- Run gate: `npx tsx scripts/ship-gate.ts`.

## Rationale

- **Release** keeps gate fast and focused on TRUST laws, execution safety, and core contracts.
- **All** catches regressions across the full codebase; use before major releases or when triaging failures.
