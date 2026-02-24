# Zero-Touch Connectors — Migration 162 Fix

## What Broke

- **Symptom**: Migration 162 failed when applied in environments where migration 137 was already applied, or when re-running 162.
- **Root cause**: Migration 162 used `CREATE TABLE IF NOT EXISTS adapter_action_records` with a **different schema** than migration 137. Migration 137 (CAL / counterparty adoption) already defines `adapter_action_records` with columns such as `adapter_id`, `authoritative_state_id`, and no `connection_id`. When 162 ran, the table was not recreated (IF NOT EXISTS), so later statements in 162 tried to create indexes and policies on columns that do not exist in 137’s table (e.g. `connection_id`), causing errors or conflicts.
- **Additional issues**: Re-running 162 could hit “policy already exists” if policy names were not unique or not dropped before create. Some setups also lacked `organizations` or `auth.users`, so FKs to those had to be removed.

## Why (Migration 137 Table Shape)

- **Migration 137** (`supabase/migrations/137_counterparty_adoption.sql`) owns `adapter_action_records` for the **Counterparty Adoption Layer (CAL)**:
  - Columns: `id`, `adapter_id`, `authoritative_state_id`, `action_type`, `idempotency_key`, `outcome`, `external_id`, `error_message`, `created_at`, with `UNIQUE(idempotency_key)`.
  - Used by bilateral adapters (e.g. `lib/bilateral/adapters/jira-adapter.ts`, `lib/bilateral/action-adapters.ts`) for counterparty action idempotency.
- **Zero-touch execution connectors** need a separate idempotency table keyed by **connection** (org connector) and a deterministic idempotency key, not by `adapter_id` / `authoritative_state_id`. Mixing the two in one table would require incompatible schema changes to 137’s table and would break CAL.

## What Changed

1. **New table: `connector_action_records`**
   - Used **only** by the zero-touch connector path (delegation runner and `lib/execution-connectors/idempotency.ts`).
   - Columns: `id` (BIGSERIAL), `connection_id` (TEXT, FK to `org_connections(id)`), `idempotency_key`, `execution_event_id`, `receipt_hash`, `action_key`, `external_record_id`, `outcome` (`completed` | `skipped_idempotent` | `failed`), `detail_json`, `created_at`.
   - Constraint: `UNIQUE (connection_id, idempotency_key)` to avoid cross-connection collisions and enforce idempotency.
   - Indexes: `(connection_id, created_at DESC)`, `(idempotency_key)`, and optional `(execution_event_id)` for audit.

2. **Migration 162**
   - **No** `CREATE TABLE` / `ALTER` / indexes on `adapter_action_records`; CAL’s table is untouched.
   - All FKs reference only objects created in 162 (e.g. `org_connections(id)`). No FKs to `organizations` or `auth.users`.
   - Every RLS policy has a **unique name** and is created only after `DROP POLICY IF EXISTS ...`, so 162 is **re-runnable** without “policy already exists”.
   - Indexes use `CREATE INDEX IF NOT EXISTS`.

3. **Code**
   - **Delegation runner** (`lib/vnel/delegation-runner.ts`): Uses `connector_action_records` only. Builds idempotency key via `buildConnectorIdempotencyKey`, checks `findConnectorActionRecord`, and records with `recordConnectorActionRecord` (outcome `completed` / `failed`). Duplicate key on insert is treated as idempotent success.
   - **Idempotency helpers** (`lib/execution-connectors/idempotency.ts`): `buildConnectorIdempotencyKey` (deterministic sha256), `findConnectorActionRecord`, `recordConnectorActionRecord`. No use of `adapter_action_records`.
   - **Bilateral / CAL adapters** (`lib/bilateral/adapters/jira-adapter.ts`, `lib/bilateral/action-adapters.ts`): **Unchanged**; they continue to use `adapter_action_records` only.
   - **Execution connector adapters** (e.g. `lib/execution-connectors/adapters/jira.ts`): Do **not** write to any action table; they return a result and the **runner** writes to `connector_action_records`.

4. **Tests**
   - `tests/connectors/connector-idempotency.test.ts`: Covers deterministic idempotency key, find/record behavior, duplicate handling, and that running the runner twice with the same intent does not duplicate adapter calls or records.

## Recovery Steps If 162 Was Already Applied

If you previously applied a broken or partial 162 (e.g. with the old `adapter_action_records` section or conflicting policies), use one of the following.

### Option A: Reset and re-run migrations (recommended for dev/local)

1. Reset the DB (e.g. `supabase db reset` or drop and recreate the schema).
2. Run all migrations from scratch so 137 creates `adapter_action_records` and 162 creates only `connector_*` objects and `connector_action_records`.

### Option B: Manually drop only 162-created objects, then re-run 162

Run the following **only** if you are sure these objects were created by 162 and are not used elsewhere. Order matters because of FKs.

```sql
-- Drop policies first (avoids dependency issues)
DROP POLICY IF EXISTS "Service role only connector_rate_limits" ON connector_rate_limits;
DROP POLICY IF EXISTS "Service role only connector_oauth_states" ON connector_oauth_states;
DROP POLICY IF EXISTS "Service role only connector_action_records" ON connector_action_records;
DROP POLICY IF EXISTS "Service role only connector_events" ON connector_events;
DROP POLICY IF EXISTS "Service role only connection_secrets" ON connection_secrets;
DROP POLICY IF EXISTS "Service role only org_connections" ON org_connections;

-- Drop tables (CASCADE removes dependent objects)
DROP TABLE IF EXISTS connector_rate_limits;
DROP TABLE IF EXISTS connector_oauth_states;
DROP TABLE IF EXISTS connector_action_records;
DROP TABLE IF EXISTS connector_events;
DROP TABLE IF EXISTS connection_secrets;
DROP TABLE IF EXISTS org_connections;
```

Then re-apply migration 162 (run `supabase/migrations/162_zero_touch_execution_connectors.sql` or your migration runner).

### Option C: Fix in place (if 162 only added policies/indexes on the wrong table)

If the only mistake was creating policies or indexes on `adapter_action_records` in 162:

1. Drop those policies/indexes that 162 added on `adapter_action_records` (match names from the old 162 script).
2. Create the new `connector_action_records` table and its indexes/policies by running **Section 4** (and only the connector_action_records part) of the current 162 migration.
3. Update application code to use `connector_action_records` and the idempotency helpers as above.

## Verification

- **Migration**: 162 applies cleanly when 137 is already applied; re-running 162 does not fail on policy or index conflicts.
- **Code**: No zero-touch path references `adapter_action_records`; only `connector_action_records`. CAL path still uses `adapter_action_records`.
- **Idempotency**: Two runs of the delegation runner for the same intent produce a single adapter execution and a single row per action in `connector_action_records` (second run skips adapter and does not insert a duplicate).
- **DB**: Table `connector_action_records` exists and has `UNIQUE (connection_id, idempotency_key)`.

## References

- Migration 137: `supabase/migrations/137_counterparty_adoption.sql`
- Migration 162: `supabase/migrations/162_zero_touch_execution_connectors.sql`
- Idempotency: `lib/execution-connectors/idempotency.ts`
- Delegation runner: `lib/vnel/delegation-runner.ts`
- Tests: `tests/connectors/connector-idempotency.test.ts`
