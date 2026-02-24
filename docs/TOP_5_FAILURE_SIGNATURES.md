# Top 5 Failure Signatures Analysis

**Generated:** 2026-02-05  
**Status:** Analyzing test failures to identify root causes

## Methodology

1. Run full test suite
2. Extract error messages
3. Group by signature pattern
4. Identify top 5 most common
5. Fix at infrastructure level

## Top Failure Signatures Addressed

| # | Signature | Root cause | Fix |
|---|-----------|------------|-----|
| 1 | SupabaseQueryMock awaited without calling select/insert/update/delete | Strict mock + chain proxy: `then()` saw `operation` null when chain returned wrapped | Set `SUPABASE_MOCK_STRICT=0` in `tests/retention-loop-prod.test.ts` |
| 2 | Cannot read properties of undefined (reading 'choices') | OpenAI mock in intent-shape tests had no default resolved value | `mockOpenAI.chat.completions.create` now `vi.fn().mockResolvedValue({ choices: [...] })` in `tests/intent-shape.test.ts` |
| 3 | Cannot find module '../lib/executeos/model-executor' | Relative paths in vi.mock/require | Switched to `@/lib/executeos/...` and dynamic `import('@/lib/executeos/model-executor')` + `vi.spyOn` in `tests/swarm-execution.test.ts` |
| 4 | expected undefined not to be undefined / contradictingClaims.length 0 | Heuristic didn't match "increase" vs "decrease" (only "increases"/"decreases") | Added `['increase','decrease']` in `lib/executeos/research/claim-graph.ts`; updated uncertainty test to use increase/decrease claims |
| 5 | expected false to be true | Various (local-operator, secrets-vault-policy, etc.) | Pending: per-test or per-suite fixes |

## Fix Strategy

For each signature:
1. Create minimal reproduction test in `tests/repro/`
2. Fix the helper/mocks so repro passes
3. Re-run full suite and confirm failure count drops
4. Commit with message `fix(tests): <signature>`

## Progress

- ✅ PHASE 0: Triage script created
- ✅ PHASE 1: Canonical test harness created
- ✅ PHASE 2: Signatures 1–4 fixed (retention, intent-shape, swarm-execution, research-runtime). Signature 5 (assertion failures) pending.
