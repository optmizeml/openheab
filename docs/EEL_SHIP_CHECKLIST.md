# EEL Ship Checklist

Use this before considering the Economic Enforcement Layer production-ready.

## Migrations

- [ ] Migration 139 applied: `transaction_intents.organization_id`, `remediation_strategies` (system_name, adapter_action, min_confidence, requires_dispute_override), `deliveries.status` includes `running`
- [ ] Migration 138 applied: operational_validity, operational_violations, remediation_strategies, operational_cost_events

## Backfill

- [ ] Run backfill for existing intents: `npx tsx scripts/backfill-transaction-intents-org.ts --dry-run` then without `--dry-run`; capture updated vs skipped counts

## CRONs

- [ ] `operational-validity-monitor` enabled (e.g. hourly)
- [ ] `deliveries-dispatch` enabled (e.g. every 1–5 min)
- [ ] Env `DELIVERY_BATCH` set if desired (default 50)

## Monitoring

- [ ] Deliveries: track failed count (status = failed) and last_error
- [ ] Violations: count by status (open, remediating, resolved, escalated)
- [ ] Remediation: adapter_action_records outcome distribution (executed vs skipped_idempotent vs error)

## Security

- [ ] Outbound payloads signed where secret is available (timestamp + nonce + HMAC)
- [ ] Replay window enforced (timestamp in payload)

## Privacy

- [ ] No amounts or merchant names in default outbound payloads
- [ ] Subject is type + fingerprint only

## Verification

- [ ] Pre-check/check return headers `X-ExecutionOS-Operational-Validity` and `X-ExecutionOS-Consequence`
- [ ] GET `/api/reliance/economic-impact?system=...` returns message and counts
- [ ] Internal page `/internal/enforcement` shows last 50 violations (auth required)
