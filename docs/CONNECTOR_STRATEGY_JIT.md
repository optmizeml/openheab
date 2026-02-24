# JIT Connector Strategy

**Just-In-Time (JIT) permissions:** Connectors are requested only when a task truly needs them. Users can run tasks immediately without "connect everything" onboarding.

## Why JIT

- **Growth:** Users can start with zero connectors; first-run success for content and browser tasks.
- **Trust:** One connector at a time, with a clear "why" and "what I will do."
- **Recovery:** When a connector is missing or broken, the system pauses with one sentence and one CTA (no silent or fake completion).

## Rules

1. **No upfront connector requirement**  
   Users are never forced to connect Gmail, Slack, etc. before running a task.

2. **Single Permission Card when needed**  
   When a step requires a connector (e.g. "send from my Gmail"), show one card:
   - **Why:** e.g. "To send this email from your Gmail, I need Gmail access."
   - **What:** What the system will do with the permission.
   - **Primary CTA:** "Connect Gmail"
   - **Secondary (if feasible):** "Use Browser Instead" or "Skip this step" / "Create draft only"

3. **Connector readiness before execution**  
   Before executing a step that uses a connector, the engine checks connector health (`canPerformAction`). If not connected/expired/missing scopes:
   - Pause with reason `authentication`.
   - Emit `execution_paused` with `reasonCode`, `suggestedNextAction`, `connectorId`.
   - UI shows one sentence and the Connect CTA.

4. **Fallback rung**  
   Prefer steps that do not require connectors (content, browser, assisted). If a connector is required, the planner may still offer a fallback (e.g. draft-only) when possible.

5. **No silent failure**  
   Connector failures emit a canonical event with `reasonCode` (e.g. `TOKEN_EXPIRED`, `MISSING_SCOPE`, `NOT_CONNECTED`) and `suggestedNextAction`. No stack traces or generic "something went wrong" in the UI.

## Implementation

- **Health contract:** `lib/connectors/health-contract.ts` — normalized statuses (`connected` | `expired` | `missing_scopes` | `error` | `not_connected`), `canPerformAction`, `stepActionTypeToHealthAction`.
- **API:** `GET /api/connectors/health`, `GET /api/connectors/[name]/health` — return connector summary/detail for the current user.
- **Engine:** Before executing a step, map `step.action.type` to health action; if connector required and not allowed, pause with authentication and CTA.
- **Planner:** Prefer non-connector steps; when a connector is required, system pauses at that step and shows Connect CTA if not connected.
- **UI:** Execution drawer and pause handling show Connect CTA using `connectorId` / `suggestedNextAction` when `reason === 'authentication'`.

## Source of truth

- Required scopes and action→connector mapping: `lib/connectors/health-contract.ts` (`ACTION_CONNECTOR_MAP`, `CONNECTOR_SCOPES`).
- OAuth storage: `oauth_connections` (keyed by `user_id`, `provider`). Token refresh and revoked→expired handling: `lib/connectors/token-management.ts`, `lib/connectors/connector-health.ts`.
