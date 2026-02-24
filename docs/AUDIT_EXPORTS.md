# Audit Exports

Enterprise audit log and evidence bundle exports.

## Audit Log Export

**Endpoint:** `GET /api/org/[id]/export/audit?since=...&format=json|csv` (INTERNAL_UI, admin only)

**Includes:**
- `execution_feed_events`: All feed events (redacted summaries)
- `execution_runs`: All execution runs
- `execution_run_steps`: Step details (if available)

**Redaction:**
- UUIDs truncated to first 8 chars + "…"
- Tokens replaced with `[TOKEN]`
- No secrets, org IDs, or device IDs exposed

**Formats:**
- JSON: Full structured data
- CSV: Simple tabular format

## Evidence Bundle Export

**Endpoint:** `GET /api/org/[id]/export/evidence?executionEventId=...` (INTERNAL_UI, admin only)

**Includes:**
- `verify_json`: Human summary, status, timestamps
- `receipt_envelope`: Signed receipt (if available)
- `reference_block`: Machine-readable reference

**Cache:** `Cache-Control: private, no-cache`

## UI

`/org/[id]/integrations/execution/exports`:
- Export audit log (JSON/CSV buttons)
- Export evidence bundle (input event ID)
