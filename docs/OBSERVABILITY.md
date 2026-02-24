# Observability

## Sentry

- **Frontend + backend** are instrumented via `@sentry/nextjs` (sentry.client.config.ts, sentry.server.config.ts, sentry.edge.config.ts).
- **Context on every event:** Request ID, (hashed) user ID, execution run ID, goal ID. Use hashed user ID in production for privacy where appropriate.
- **Breadcrumbs:** Add breadcrumbs for router decisions (mode, domain, confidence), execution governor blocks (e.g. "allowExecution: false", "kill switch enabled"), and proof bundle generation. Use `Sentry.addBreadcrumb()` or the helper in `lib/utils/sentry-integration.ts`.

## Request IDs

- All API responses and logs should include a request ID (e.g. `generateRequestId()` from `lib/logger`) for tracing.

## Dashboards

- **Supabase:** Use SQL queries for execution counts, goals by status, credits usage, permission grants. Example: `SELECT date_trunc('day', created_at), count(*) FROM execution_runs GROUP BY 1`.
- **Sentry:** Errors by tag (mode, action, runId), performance by transaction.
- **Vercel:** Deployment and function logs.

## Kill switch

- **Global (system-wide):** `system_settings.kill_switch_enabled` or `POST /api/admin/kill-switch` with `KILL_SWITCH_SECRET`. When enabled, Execution Governor returns `allowExecution: false`; no new EXECUTE runs start. Target: effective in **<60s** (single DB write + governor reads on next request).
- **UI:** Show "Execution temporarily paused" when kill switch is on; THINK and PREPARE remain available so users are not blocked from content/planning.
