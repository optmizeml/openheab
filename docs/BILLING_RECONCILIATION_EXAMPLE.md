# Billing Reconciliation — Before vs After

Comparison only. No marketing language.

## Before

- **Stripe webhook handler**: Receives `invoice.paid`, `customer.subscription.deleted`, etc. Writes to local DB. Calls internal provisioning API.
- **Idempotency wrapper**: Deduplicates by Stripe event ID. Retries on conflict.
- **Retry queue**: Failed provisioning requests go to a queue. Cron processes the queue.
- **Reconciliation cron**: Periodically compares Stripe subscription state with app access table. Generates discrepancy list. Triggers repair.
- **Access repair script**: For each discrepancy, calls provisioning API or revokes access. Manual run or cron.

```pseudo
// Stripe webhook
on stripe_event(e):
  save_event(e)
  if e.type == "invoice.paid":
    enqueue(provision(subscription_id))
  if e.type == "invoice.payment_failed":
    enqueue(revoke(subscription_id))

// Reconciliation cron (every 15 min)
for sub in stripe_subscriptions:
  access = get_app_access(sub)
  if paid(sub) and !access:
    enqueue(provision(sub))
  if !paid(sub) and access:
    enqueue(revoke(sub))
```

## After

- **Stripe webhook**: Sends event to ExecutionOS. Maps to canonical event type. Inserts into clearing pipeline. Responds 200.
- **Provisioning report**: App reports `access_granted` or `access_revoked` to ExecutionOS. Same subject_hash derivation.
- **Clearing endpoint**: Single source of truth. Returns `canonical`, `causal_chain`, `reliance_level`, `policy`, `drift_status`, `billing_status`. No reconciliation cron.

```pseudo
// Stripe webhook
on stripe_event(e):
  event_type = map_stripe_to_canonical(e.type)
  subject_hash = sha256("billing|" + e.subscription_id)
  insert_canonical_event(execution_event_id, subject_hash, event_type)

// App provisioning
on access_granted(subscription_id):
  insert_canonical_event(..., "access_granted")
on access_revoked(subscription_id):
  insert_canonical_event(..., "access_revoked")

// Policy (call clearing endpoint)
clearing = GET /api/public/clearing/{execution_event_id}
if clearing.drift_status == "lagging":
  wait
if clearing.drift_status == "diverged":
  reconcile
if clearing.billing_status == "paid_and_provisioned":
  proceed
```

## Summary

| Before | After |
|--------|--------|
| Webhook + idempotency + retry queue | Webhook → ExecutionOS |
| Reconciliation cron | Clearing endpoint determines state |
| Access repair script | Policy from clearing (wait / reconcile) |
