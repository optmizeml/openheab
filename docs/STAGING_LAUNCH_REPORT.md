# Staging Launch Report

## Pre-launch validation (run locally)

| Command | Status | Notes |
|---------|--------|------|
| `npm run typecheck` | ✅ | Must pass |
| `npm run lint` | ✅ | Warnings allowed |
| `npm run test:gate` | ✅ | Must pass |
| `npm run test:ci:core` | ✅ | Must pass |

## Staging preparation (with staging env)

| Command | Status | Notes |
|---------|--------|------|
| `npm run verify:prod-env` | ⏳ | Set staging env vars first |
| `REAL_SERVICES=1 npm run test:real-services -- --target=staging` | ⏳ | Requires REAL_SERVICES=1 + staging Supabase/OAuth/Stripe |
| `npm run proof:pack` | ⏳ | Run after real-services to populate PROOF_PACK.md |

## Proof anchors (after real execution)

When real-services or manual staging runs complete, capture:

| Anchor | Source | Example |
|--------|--------|---------|
| Gmail message ID | proof bundle `proof.id` or execution_proofs | `msg-abc123` |
| Calendar event ID | proof bundle `proof.id` or execution_proofs | `event_xyz` |
| Stripe session/event ID | receipt or webhook log | `cs_xxx` / `evt_xxx` |
| Timestamps | proof bundle `proof.timestamp` | ISO 8601 |
| Links | proof bundle `proof.link` | Gmail/Calendar view URL |

## Definition of done (staging)

- [ ] All local checks green (typecheck, lint, test:gate, test:ci:core)
- [ ] verify:prod-env passes with staging env
- [ ] Real-services E2E run (optional, with REAL_SERVICES=1) and proof:pack updated
- [ ] No regression in CI core; new failures fixed in production code with regression test
