# Execution Budgets

Per-org cost controls and quotas.

## Budget Limits

**Table:** `org_execution_budgets`

- `max_actions_per_hour`: Max connector actions per hour (default: 30)
- `max_actions_per_day`: Max connector actions per day (default: 500)
- `max_failures_per_hour`: Max failures per hour before throttling (default: 100)
- `max_sidecar_runs_per_hour`: Max sidecar execution runs per hour (default: 50)
- `max_runtime_runs_per_hour`: Max runtime node runs per hour (default: 20)

## Enforcement

Budgets checked in:
- `/api/sidecar/execute` → `sidecar_runs_per_hour`
- `/api/cron/connector-execution` → `actions_per_hour`
- `/api/cron/autopilot` → `actions_per_hour`

## Budget Exceeded Behavior

When budget exceeded:
- Returns `decision: 'blocked_by_scope'` with `reasonCode: 'budget_exceeded'`
- Feed event: "Execution paused — rate limit reached."
- `why-blocked.ts` explains: "Execution paused — rate limit reached. Check execution budgets in settings."

## Telemetry

Internal telemetry includes `budget_blocks_7d` count.
