# Execution scale limits

Concurrency and backpressure to avoid hammering providers and the runtime.

## Connector execution cron

- **Per-provider concurrency** (in-memory, cron process scope):
  - slack 10, jira 5, zendesk 5, google 10, stripe 5, salesforce 3, okta 3, microsoft 5, xero 3.
- Due queue items are grouped by provider; only the first N per provider (N = limit above) are locked and processed per run.
- When an item is skipped due to provider cap, the metric `execution_connector_throttled_7d` is incremented for that org.

## Runtime node

- **Concurrent page instances**: 2. Only two plans execute at once; additional dequeued items wait.
- **Queue backpressure**: If the local queue has ≥ 200 items (queued + running), POST `/enqueuePlan` returns **429** with body `{ error: 'Queue at capacity', reason: 'Too many queued plans; try again later' }`.
