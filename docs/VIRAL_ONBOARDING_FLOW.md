# Viral Onboarding Flow

## Goal

One-screen onboarding that delivers a "holy sh*t" outcome in ~60 seconds: user picks one of 6 starter goals, we THINK (or PREPARE/EXECUTE with 1-tap permission), then show a shareable receipt with optional referral code.

## Routes

- **`/onboarding/simple`** — Single screen: headline + 6 starter chips + free-text input. No explainer, no feature list. Referral code supported via `?ref=CODE`.
- **`/app?firstTask=true`** — App with first-task context: show golden first task, optional connector CTA with 1-tap permission, then run 1 small real action or simulate with proof-mode. After first win, show shareable receipt and referral code.

## Flow

1. User lands on `/onboarding/simple` (or `/app?firstTask=true` if returning).
2. User taps one of 6 chips or types a goal. Chips: sales script, email template, meeting agenda, quick win, week summary, draft follow-up.
3. We immediately: run THINK (or PREPARE/EXECUTE); if a connector is needed, show 1-tap permission card (scope, duration, preview).
4. Execute 1 small real action if connected, or simulate with proof-mode and show "what would have happened."
5. Show shareable receipt (time saved, credits used, outcome) with referral code for sharing.

## Status mechanics (optional)

- **Streaks:** Consecutive days with at least one completed task.
- **Weekly time saved:** Aggregate "time saved" from receipts.
- **"Handled while you were away":** Count of tasks completed without user present.

## Tracking (privacy-safe)

- Funnel events: `onboarding_started`, `starter_goal_selected`, `first_task_completed`, `receipt_shared`, `referral_used`.
- No PII in event payloads; use hashed user id or session id where needed for funnel metrics.

## Implementation

- Onboarding UI: `app/onboarding/simple/page.tsx` (6 chips, redirect to `/app?firstTask=true`).
- Golden first task: `lib/executeos/golden-first-task.ts` (first task execution, proof, receipt).
- First-task context in app: handle `firstTask=true` in app page or chat interface to show onboarding state and receipt CTA.
