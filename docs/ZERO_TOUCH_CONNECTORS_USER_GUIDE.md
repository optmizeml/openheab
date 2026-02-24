# Zero-Touch Execution Connectors — User Guide

This guide explains how to connect supported providers (Jira, Zendesk, Slack, **Salesforce**, **Okta**, **Microsoft 365**) so that ExecutionOS can execute real actions (comments, transitions, messages) after a one-time connection. No marketing language; operational only.

---

## What “Connected” means

- You connect an **organization** to a provider once via OAuth.
- Credentials are stored **encrypted** (AES-256-GCM) and bound to that org and connection.
- ExecutionOS can then run **real vendor actions** (e.g. add comment, close ticket, post message) when workflows run, subject to safety gates (Guardian mode, finality, assumed/reliance).

---

## How to connect

1. Go to **Org → Integrations → Connectors** (e.g. `/org/{your-org-id}/integrations/connectors`).
2. Under the provider, click **Connect**.
3. You are redirected to the provider’s authorization page. Sign in and approve the requested scopes.
4. After approval, you are redirected back to the Connectors page with a “Connected” (or “Successfully connected”) state for that provider.

**Requirements**

- You must be a member of the organization.
- For Jira: use a Jira Cloud site; OAuth 3LO is used.
- For Zendesk: ensure `ZENDESK_SUBDOMAIN` is set in the environment for your subdomain.
- For Slack: OAuth v2; the app will request the configured scopes (e.g. `chat:write`, `chat:write.public`).

---

## Salesforce

- **Connect:** Click Connect for Salesforce. You are redirected to the Salesforce OAuth authorize URL (login or test.salesforce.com per env). Approve scopes (e.g. `api`, `refresh_token`). Callback stores the connection and **instance URL** in `org_connections.metadata.instance_url` (no tokens in metadata).
- **Test:** Test performs a read-only check against the instance. If the token is expired or invalid, status becomes **Needs Reauth**.
- **Revoke:** Revoke sets connection status to **revoked**, deletes encrypted secret material from `connection_secrets`, and records a `revoke` event.
- **Finish the work / closure blocks:** Comment and close actions use the adapter with a **closure block** (comment body at minimum). Closure block is PII-safe (execution_event_id, verify URL, optional hash). Execution policy gating applies: degraded allows only comment/note; assumed/must_rely/irreversible block all writes.
- **Safety gates:** Guardian unsafe/halted => no execution. Guardian degraded => only non-destructive (comment/note). Assumed or must_rely or finality=irreversible => no execution (recorded as execute_skipped_assumed or equivalent).
- **Troubleshooting:** **needs_reauth** — token expired or invalid_grant; reconnect from Connectors. **pending finishes** — queued/failed actions; cron retries; reconnect if blocked_needs_reauth. **blocked_guardian** — set Guardian to normal for execution.

---

## Okta

- **Connect:** Click Connect for Okta. Redirect to Okta OAuth2 authorize (domain from `OKTA_DOMAIN` or issuer). Approve scopes (e.g. `okta.users.read`, `okta.groups.read`). Callback stores **base URL** in `org_connections.metadata.base_url` (no tokens in metadata).
- **Test:** Test performs a read-only check. 401 or invalid_grant sets status to **Needs Reauth**.
- **Revoke:** Revoke sets status to **revoked**, clears encrypted secrets, records `revoke` event.
- **Finish the work / closure blocks:** Reference attachment uses a safe profile attribute (e.g. execution_event_id only); no PII. Execution policy: degraded => non-destructive only; assumed/must_rely/irreversible => block all writes.
- **Safety gates:** Same as above: guardian unsafe/halted => no execution; degraded => comment/note/reference only; assumed/must_rely/irreversible => block all.
- **Troubleshooting:** **needs_reauth** — reconnect. **pending finishes** — cron retries; reconnect if blocked_needs_reauth. **blocked_guardian** — Guardian must be normal.

---

## Microsoft 365

- **Connect:** Click Connect for Microsoft. Redirect to Microsoft identity (common or tenant-specific). Approve scopes (e.g. `User.Read`, `offline_access`). Callback stores **tenant ID** in `org_connections.metadata.tenant_id` when present in the token response (omitted if not available; no tokens in metadata).
- **Test:** Test performs a read-only check. Token expired or 401 sets **Needs Reauth**.
- **Revoke:** Revoke sets status to **revoked**, clears encrypted secrets, records `revoke` event.
- **Finish the work / closure blocks:** Teams message actions include the **closure block** (compact, PII-safe). Execution policy: degraded => only non-destructive (message/comment); assumed/must_rely/irreversible => block all writes.
- **Safety gates:** Guardian unsafe/halted => no execution. Guardian degraded => message/comment only. Assumed/must_rely/irreversible => block all.
- **Troubleshooting:** **needs_reauth** — reconnect. **pending finishes** — cron retries; reconnect if blocked_needs_reauth. **blocked_guardian** — Guardian must be normal.

---

## How to test a connection

1. On the Connectors page, find the provider card.
2. Click **Test**.
3. The system performs a **read-only** check:
   - **Slack:** `auth.test`
   - **Jira:** `GET /myself` (or equivalent)
   - **Zendesk:** `GET /api/v2/users/me.json`
4. If the test succeeds, the status stays **Connected** and “Last test” is updated.
5. If it fails (e.g. token expired), the status may change to **Needs Reauth** and a redacted error code is stored (no secrets in logs or UI).

---

## Actions per provider

- **Slack:** post_message, add_reaction (non-destructive), reply_in_thread (non-destructive).
- **Jira:** comment, transition_issue, close_ticket, assign_issue (non-destructive), set_priority (non-destructive).
- **Zendesk:** comment, add_internal_note, close_ticket, set_tags (non-destructive), set_assignee (non-destructive).
- **Salesforce:** comment, set_case_owner (non-destructive), set_case_status (gated; blocked in degraded).
- **Okta:** attach_reference_note, add_user_to_group (gated), suspend_user (gated; default blocked unless explicitly allowed).
- **Microsoft 365:** post_message (Teams), closure block in message.

Non-destructive actions run when Guardian is degraded; destructive or gated actions require Guardian normal and appropriate finality/reliance.

---

## How execution works after connection

- When a **delegation intent** is accepted and the workflow maps to connector actions (e.g. “close Jira ticket”, “add Zendesk internal note”), the **delegation runner**:
  1. Resolves the org’s active connection for that provider.
  2. Applies **safety gates** (see below).
  3. Builds an **idempotency key** from connection, action, and execution event (so the same event does not trigger the same action twice).
  4. If the action was not already recorded in `connector_action_records`, it calls the connector adapter (e.g. Jira API) and records the result; otherwise it skips (idempotent).
- Where available, a **receipt/verification link**, **execution_event_id**, and **receipt_hash** (no PII) may be attached to the payload (e.g. in a Jira comment).
- **Closure blocks**: When an outcome is finalized (firm or irreversible), the system posts a deterministic, privacy-safe **closure block** into the connected system (Jira comment, Zendesk internal note, Slack message). The block includes a one-sentence statement, “What you should do”, and a REFERENCE section with Event ID, Verify URL, and optional Hash. No PII; see `docs/CLOSURE_BLOCK_STANDARD.md`.

---

## Guaranteed finish

- If a connector action fails with a **transient** error (e.g. 429, 5xx, timeout), the system enqueues it for retry with exponential backoff (cron: `/api/cron/connector-execution`). No user action required.
- If the failure is an **auth** error (401, invalid token), the connection is marked **Needs Reauth** and the job is marked **blocked_needs_reauth**. Reconnect from the Connectors page to unblock.
- **Pending finishes**: On the Connectors page, each connection can show a “Pending finishes” count (queued or failed in the last 7 days) and the last error code. Cron retries automatically; you only need to reconnect when status is **Needs Reauth**.

---

## Safety model

- **Guardian mode**
  - **Unsafe / Halted:** No connector execution. The system records `execute_fail` with reason `guardian_blocked`.
  - **Degraded:** Only non-destructive actions (e.g. comment, internal note, post message) are allowed; transitions/close are blocked unless explicitly allowlisted.
- **Protocol (assumed / reliance)**
  - If the operational state is **assumed**, workflow execution that would perform business operations (e.g. close ticket) is skipped and recorded (e.g. `execute_skipped_assumed`).
  - If **must_rely**, only state-mirroring/reference actions are allowed; destructive actions require appropriate finality.
- **Finality**
  - Destructive actions require finality **irreversible** or an explicit “reversible” classification where policy allows.

---

## How to revoke

1. On the Connectors page, find the provider card.
2. Click **Revoke** (or **Disconnect**) and confirm.
3. The connection status is set to **revoked**, encrypted secret material is removed, and a `revoke` event is recorded. No secrets are left in the system.

---

## Idempotency

- All connector execution idempotency is done via **connector_action_records** (unique per connection + idempotency key).
- The same **execution_event_id** (and connection + action) will not run the adapter twice; the second run reuses the existing record.

---

## Status and events

- **Status API** (`GET /api/connectors/status?org=...`) returns, per connection: provider, status, actionable status (ok / needs_reauth / revoked / error), last test time, last error code (redacted), last event snippet. **No secrets** are ever returned.
- Event types you may see: `oauth_start`, `oauth_callback`, `token_refresh`, `test_ok`, `test_fail`, `execute_ok`, `execute_fail`, `revoke`.

---

## Troubleshooting

- **Needs Reauth:** Token expired or invalid. Click **Reconnect** and complete OAuth again. Pending jobs in **blocked_needs_reauth** will not retry until the connection is active again.
- **Error:** Check “Last error” on the card (redacted). Run **Test** again after fixing (e.g. reconnecting or fixing provider config).
- **Pending finishes:** If you see a count > 0, some actions are queued or failed. Cron retries queued items automatically. If the count stays high, check **blocked_guardian** (Guardian mode must be normal) or **blocked_needs_reauth** (reconnect).
- **Execution not running:** Ensure Guardian mode is not **unsafe** or **halted**. In **degraded**, only non-destructive actions run. Check that the workflow maps to the intended adapter actions and that the connection is **active**.
