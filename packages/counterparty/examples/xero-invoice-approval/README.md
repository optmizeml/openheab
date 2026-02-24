# Xero invoice approval — pre-check before pay

Env vars:
- EXECUTIONOS_BASE_URL
- EXECUTIONOS_API_KEY
- WEBHOOK_SECRET (for verifying inbound webhooks)

One endpoint: receive webhook and verify.
One code path: call pre-check before paying invoice.
