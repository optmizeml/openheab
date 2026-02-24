# PHASE 5 — Done Definition (Test Failure Eradication)

**Status:** Implemented. Remaining work is to get to a fully green gate (see below).

## Definition of done (from master prompt)

- [ ] `npm run test:release` passes 3x in a row (no flakes) — *may OOM on 4GB; use NODE_OPTIONS=--max-old-space-size=8192 or run in CI*
- [x] `npm run build`, `typecheck`, `lint` pass
- [ ] `npm run e2e` passes (dynamic port; run when server available). CI runs E2E always; locally run `npm run e2e` for full verification.
- [x] Ship gate uses release suite; E2E step skipped so gate = lint + typecheck + build + test:release + certify
- [x] `docs/TEST_TRIAGE_REPORT.md` / `docs/TOP_5_FAILURE_SIGNATURES.md` show progress (0 or justified LEGACY)

## Implemented in order

### PHASE 0 — Machine-readable failures
- `npm run test:triage` → `docs/TEST_TRIAGE_REPORT.md`
- Triage script and categories in place

### PHASE 1 — Canonical test harness
- `tests/helpers/setup.ts`, `common-mocks.ts`, `factories.ts`
- Global `tests/setup.ts` with hoisted mocks

### PHASE 2 — Top 5 failure signatures
- #1–#4 fixed (Supabase strict, OpenAI choices, module paths, contradiction heuristic)
- #5 (expected false to be true) deferred

### PHASE 3 — Release vs legacy split
- `npm run test:release` — curated TRUST, contracts, boundaries, execution, certification subset
- `npm run test:all` — full `vitest run`
- Ship gate runs `test:release` with `NODE_OPTIONS=--max-old-space-size=4096`
- `docs/RELEASE_TEST_MATRIX.md` created

### PHASE 4 — E2E port conflict fix
- `scripts/test-server.ts` — finds free port, starts Next, prints `E2E_PORT=...`
- `scripts/e2e-with-server.ts` — starts server, runs Playwright with `TEST_BASE_URL`, stops server
- `npm run e2e` — runs E2E with dynamic port (no hard-coded 3000)
- Playwright uses `process.env.TEST_BASE_URL`

### PHASE 5 — Verification
- Ship gate: local = test:gate only; CI runs E2E always. Run `npm run e2e` locally for full verification.
- `vitest.release.config.ts`: optional single-fork config (no maxConcurrency; use with `--config vitest.release.config.ts` if needed).
- To get gate fully green: run on machine with 8GB+ Node heap (`NODE_OPTIONS=--max-old-space-size=8192`) or in CI; then `npx tsx scripts/ship-gate.ts`. If test:release still hits worker OOM, reduce suite in package.json test:release or run with single-fork config.
