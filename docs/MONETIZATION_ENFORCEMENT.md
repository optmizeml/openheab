# Monetization Enforcement

## Principles

- **Credits governor is server-side only.** No client trust for credits. Every EXECUTE action must debit credits by deterministic cost.
- **Trial:** Limited credits; then paywall. Out-of-credits users cannot execute.
- **Abuse prevention:** Per-user rate limits, optional device fingerprinting, anomaly detection.

## Server-Side Enforcement

1. **Before any EXECUTE step:** Call `checkUsageAllowed(userId, actionType)`. If `allowed === false`, do not run the action; return reason (e.g. "Insufficient credits", "Daily limit reached").
2. **After approval:** Call `checkUsageAllowed` again without `previewOnly` to deduct credits (or call `deductCredits` in the same flow as the single source of truth).
3. **Costs:** Deterministic per action type via `getCreditsCost(actionType)` (e.g. email.send = 5, calendar.create_event = 3).

## Integration Points

- **Usage governor:** `lib/billing/usage-governor.ts` — `checkUsageAllowed`, `getCostPreview`, `getUsageMeter`.
- **Credits:** `lib/billing/credits.ts` — `getCreditsBalance`, `deductCredits`, `getCreditsCost`.
- **Plans:** `lib/billing/plans.ts` — `getUserPlan`, tier limits.
- **Execution path:** Every API or engine path that performs an EXECUTE step must call `checkUsageAllowed` (and deduct) server-side. Do not rely on client-supplied balance or flags.

## Pricing and Upgrade UX

- Pricing table page; in-app "you're out of credits" drawer.
- Stripe checkout and customer portal for upgrade.
- Receipts include "time saved" and "credits spent" where applicable.

## Plan Limits (Reference)

- **FREE:** 10 actions/day, 100/month; 100 credits/month.
- **PRO:** 100/day, 1000/month; 1000 credits/month.
- **ELITE:** Unlimited; 10000 credits/month.

## Tests

- CI core tests assert: deterministic credit costs, plan limit constants, and that execution is blocked when usage check returns disallowed (see `tests/billing/usage-enforcement.test.ts`).
