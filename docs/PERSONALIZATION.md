# Personalization System

ExecuteOS uses an Operational Profile to tailor behavior to each user. Real personalization, not settings.

## Operational Profile v2

### Data Model

- **Table:** `operational_profiles`
- **Key:** `user_id` (unique)
- **Fields:**
  - `timezone` — from browser or manual
  - `working_hours` — JSON: days, start, end
  - `communication_style` — direct | warm | concise | detailed
  - `risk_tolerance` — low | medium | high
  - `approval_policy` — payments, browser, connectors
  - `default_proof_level` — standard | strict
  - `priorities_ranked` — Money/Time/Health/Relationships/Compliance
  - `top_context` — role, primary_goals, common_tools
  - `pos_brief` — Personal Operating System Brief (markdown)

### APIs

- **GET `/api/profile`** — Returns profile or defaults
- **POST `/api/profile`** — Updates profile (validates payload)
- **GET `/api/profile/bootstrap`** — Profile + quick personalization suggestions

### Setup Flow

Route: `/setup/profile`

1. How you operate (role, goals, working hours, timezone)
2. How I should act (style, risk, approvals)
3. What matters most (priorities ranked)

Complete in under 60 seconds. After save, redirect to `/app?firstTask=true`.

### POS Brief

When a new user finishes profile, a "Personal Operating System Brief" is generated (deterministic template) and stored in `operational_profiles.pos_brief`. Shown once in-app in a collapsible "Your operating profile" panel.

### Profile-Aware Execution

- **Execution policy:** `risk_tolerance` + `approval_policy` affect approval requirements. Low risk → more approvals. Payments always require approval when `approval_policy.payments` is true.
- **Proof:** `default_proof_level=strict` requires url + screenshot + dom for browser steps.
- **Prompts:** `communication_style` and `priorities_ranked` shape drafts and recommendations.
