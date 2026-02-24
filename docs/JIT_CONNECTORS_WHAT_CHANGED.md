# What Changed: JIT Connectors & Launch Readiness

## Summary

ExecuteOS is now launchable for mass adoption with **Just-In-Time (JIT) connectors**: users can run tasks immediately without connecting any services upfront. When a task truly needs a connector, the system shows a single permission card with one primary CTA ("Connect Gmail") and optional fallback ("Use Browser Instead" / "Skip this step").

## What’s Now Possible Without Connectors

- **Content tasks:** Emails, templates, plans, scripts — work instantly (content generation, drafts).
- **Web tasks:** "Find websites / research / fill forms / apply / book" route to browser execution (paired browser) or assisted/"Needs you" when required.
- **First chip run:** Users can complete a meaningful task (e.g. "Draft an email to…", "Outline a plan for…") with zero connectors connected.
- **Browser not paired:** If the browser isn’t paired, the system shows NEEDS_YOU reason `pair_browser` with CTA "Open Settings → Browser" (unchanged).

## What Changed in Code

1. **Connector Health Contract**  
   - `lib/connectors/health-contract.ts`: Normalized statuses (`connected` | `expired` | `missing_scopes` | `error` | `not_connected`), `getConnectorsHealthSummary`, `getConnectorHealth`, `canPerformAction`, `stepActionTypeToHealthAction`.  
   - `GET /api/connectors/health` and `GET /api/connectors/[name]/health` expose health for the current user.

2. **OAuth/Token Handling**  
   - `lib/connectors/token-management.ts`: Queries keyed by `user_id` + `provider` (no `connector_id` in `oauth_connections`). Revoked tokens clear `refresh_token` so the next attempt requires reauth.  
   - `lib/connectors/connector-health.ts`: `refreshConnectorToken` uses `refreshOAuthToken` from token-management; no retry on auth failure.  
   - Google callback: Scopes stored as array; redirect URI from env with fallback.

3. **Engine: Connector Readiness**  
   - Before executing a step, the engine maps `step.action.type` to a health action and calls `canPerformAction`. If not allowed, it pauses with reason `authentication`, emits `execution_paused` with `reasonCode`, `suggestedNextAction`, `connectorId`, and the UI shows the Connect CTA.

4. **Planner**  
   - Planner instructions: Prefer steps that do not require connectors; when a connector is required, the system pauses at that step and shows the Connect CTA if not connected.

5. **Pause Reason & UI**  
   - `authentication` added to `PAUSE_REASONS` and to human-state-explanations.  
   - Execution drawer handles `reason === 'authentication'` and `connectorId` / `suggestedNextAction` for the Connect button.

6. **Tests**  
   - `tests/connector-jit-health.test.ts`: Health contract schema, missing connector → `not_connected`, `canPerformAction`, token-expired behavior, fallback (draft vs send), no silent failure (canonical event shape). Included in CI core.

## Docs

- **docs/CONNECTOR_STRATEGY_JIT.md** — Why JIT, rules, implementation pointers.  
- **docs/SYSTEM_CONSTITUTION.md** — One line added: connectors requested only when a step requires them (JIT); no upfront "connect everything."

## Non‑Negotiables Preserved

- Canonical authority: `docs/SYSTEM_CONSTITUTION.md`; reliability > capability; no blank UI; no fake completion; proof required.  
- No new UI states; no "connect everything" to start.  
- Approvals, proof gates, intent–plan lock, and step contracts unchanged.
