# Counterparty Adoption Layer (CAL)

## Goal
Make BTN + ELIL adoption trivial for external systems. Outcome-level only; signed requests + replay protection; idempotent delivery; strong observability; &lt; 1 hour integration.

## Implemented

### SECTION 1 — Counterparty integration pack
- **packages/counterparty/** Node SDK (TypeScript):
  - `ExecutionOSCounterpartyClient`: constructor, preCheck, check, verifyRelianceToken, registerWorkflow, fetchWorkflowRequirements, computeOperationalCost, handshake, subscribe, verifyAttestation, verifyToken
  - `verifyExecutionOSWebhook(headers, rawBody, secret)`: validates HMAC, timestamp, 5-min replay window
- **Reference examples**: packages/counterparty/examples/
  - xero-invoice-approval (pre-check before pay)
  - jira-close-ticket (deny/review unless verified)
  - okta-access-grant (trust tier + attestation)

### SECTION 2 — Require verification middleware
- **lib/middleware/requireExecutionOSVerification.ts**: requireExecutionOSVerification(req, options)
  - Calls workflow-requirements then authority pre-check
  - allow → continue; review → 202 + manual review path; deny → 403 + reason_code
  - Sets X-ExecutionOS-Recommended, X-ExecutionOS-Required, X-ExecutionOS-Risk

### SECTION 3 — Action adapters
- **counterparty_action_adapters** + **adapter_action_records** (migration 137)
- **lib/bilateral/action-adapters.ts**: triggerAutoAcceptActions; respects dispute_override (executionos_final vs manual_review)
- **One adapter**: Jira — close_ticket_confirmed, idempotency key = authoritative_state_id + action, records ActionRecord

### SECTION 4 — Delivery reliability
- **deliveries** table: status pending/sent/failed, attempts, next_retry_at, last_error; idempotency_key unique
- **lib/deliveries/queue.ts**: enqueueDelivery, getPendingDeliveries, recordDeliveryOutcome; signPayload (HMAC + timestamp + nonce)
- **GET /api/org/[id]/deliveries** — filter by status, show last error + retry
- **CRON /api/cron/deliveries-dispatch** — process pending with exponential backoff; dead-letter after N attempts

### SECTION 5 — Dev experience UI
- **/org/[id]/integrations/counterparty** — API key note, webhook secret, copy-paste pre-check and webhook verify snippets, last 10 deliveries, EOV-* response codes

### SECTION 6 — Security
- Webhook verifier: reject missing/invalid signature; reject timestamp outside 5-min window
- Dispute override: if manual_review → never auto-execute adapter; if executionos_final → allow auto-accept when policy allows
- Secrets: config_ref on adapters; use existing encrypted ref where available

### SECTION 7 — Tests
- counterparty-sdk.test.ts: preCheck returns decision + reason_code
- webhook-verify.test.ts: rejects wrong signature and stale timestamp; accepts valid
- middleware.test.ts: allow → allowed; deny → 403
- delivery-queue.test.ts: backoff caps
- jira-adapter.test.ts: idempotent skip when record exists

## Definition of done
A counterparty can integrate in &lt; 1 hour by copy-pasting:
- 1 middleware call to require verification
- 1 webhook handler to receive confirmations (with verifyExecutionOSWebhook)
- 1 optional adapter to auto-close or auto-approve

Manual review workload drops measurably; ExecutionOS is the easiest path to operational reliability.
