# EEL Production Hardening — File Map & Touch Points

Internal note: files touched for upgrading Economic Enforcement Layer to production-hardened.

## SECTION 0 — Audit (creation / usage sites)

- **transaction_intents creation**
  - `app/api/authority/pre-check/route.ts` — insert with decision/confidence
  - `app/api/authority/check/route.ts` — insert when external_system present
  - `lib/authority/confidence-economics.ts` — reads intents
- **operational_violations creation**
  - `lib/enforcement/violations.ts` — createOperationalViolation
  - `app/api/cron/operational-validity-monitor/route.ts` — creates violation per deny/review intent
- **notifySubscriptions / BTN broadcast**
  - `lib/authority/authority-service.ts` — calls notifySubscriptions + broadcastStateToCounterparties after setAuthoritativeState
  - `lib/authority/notify-subscriptions.ts` — direct fetch to subscription callback_urls
  - `lib/bilateral/shared-state-broadcast.ts` — DB writes (bilateral_confirmations, shared_subjects); no HTTP today
- **deliveries queue**
  - `lib/deliveries/queue.ts` — enqueueDelivery, getPendingDeliveries, recordDeliveryOutcome, signPayload
  - `app/api/cron/deliveries-dispatch/route.ts` — GET: process pending, fetch, record outcome
  - `app/api/org/[id]/deliveries/route.ts` — list by org
- **adapter trigger & config**
  - `lib/bilateral/action-adapters.ts` — triggerAutoAcceptActions (jira hardcoded), recordAdapterAction
  - `lib/bilateral/adapters/jira-adapter.ts` — executeJiraCloseTicket
  - Table: counterparty_action_adapters, adapter_action_records (migration 137)
- **org resolution**
  - pre-check/check: body organization_id, else responsibilities.organization_id by user_id
  - authoritative_states: organization_id per subject; can infer org from (subject_type, subject_fingerprint)
  - `lib/bilateral/counterparty-links.ts` — getLinksForOrganization, getLinkBetweenOrgs

## Touched files (implementation)

- `supabase/migrations/139_eel_production_hardening.sql` — org_id on intents; remediation_strategies columns; deliveries running
- `app/api/authority/pre-check/route.ts` — org resolution priority, persist organization_id, liability_risk when null
- `app/api/authority/check/route.ts` — same; persist organization_id on insert
- `app/api/cron/operational-validity-monitor/route.ts` — use intent.organization_id; infer from authoritative_states; high risk when null
- `scripts/backfill-transaction-intents-org.ts` — backfill script
- `lib/enforcement/violations.ts` — (already has organizationId in input)
- `lib/enforcement/remediation-engine.ts` — adapter-driven via registry; strategy selection; idempotency; dispute override
- `lib/enforcement/types.ts` — canonical adapter action union
- `lib/bilateral/adapter-registry.ts` — registerAdapter, getAdapter, interface
- `lib/bilateral/adapters/jira-adapter.ts` — implement registry interface
- `lib/bilateral/action-adapters.ts` — use registry
- `lib/authority/notify-subscriptions.ts` — enqueueDelivery instead of fetch
- `lib/bilateral/shared-state-broadcast.ts` — enqueue delivery for BTN (when URL available) or leave DB-only
- `lib/deliveries/queue.ts` — idempotency key format; skip when completed/sent
- `app/api/cron/deliveries-dispatch/route.ts` — lock (pending→running), DELIVERY_BATCH, backoff, failed→activity
- `docs/ECONOMIC_ENFORCEMENT_LAYER.md` — what/how/integration/delivery/privacy
- `app/internal/enforcement/page.tsx` — last 50 violations
- `docs/EEL_SHIP_CHECKLIST.md` — checklist
- `tests/enforcement/*` — pre-check org, monitor org, remediation adapter, idempotency, delivery tests
