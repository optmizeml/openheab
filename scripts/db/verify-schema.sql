-- Verify required tables/columns exist in public schema (LAUNCH gate).
-- Run via: npm run db:verify (uses scripts/db/verify-schema.ts).
-- Returns one row per missing item; empty result = PASS.

WITH required_tables AS (
  SELECT unnest(ARRAY[
    'operator_routines', 'routine_runs', 'routine_templates', 'routine_template_events',
    'pending_template_installs', 'pack_definitions', 'pack_events', 'pending_pack_installs',
    'pack_trending_daily', 'pack_featured', 'creator_codes'
  ]) AS name
),
table_checks AS (
  SELECT 'TABLE:' || t.name AS missing
  FROM required_tables t
  WHERE NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = t.name
  )
),
col_specs AS (
  SELECT 'routine_templates' AS tbl, 'is_listed' AS col UNION ALL
  SELECT 'routine_templates', 'quality_score' UNION ALL
  SELECT 'pack_definitions', 'is_listed' UNION ALL
  SELECT 'pack_definitions', 'installs_7d' UNION ALL
  SELECT 'pack_definitions', 'shares_7d'
),
column_checks AS (
  SELECT 'COLUMN:' || c.tbl || '.' || c.col AS missing
  FROM col_specs c
  WHERE NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = c.tbl AND column_name = c.col
  )
)
SELECT missing FROM table_checks
UNION ALL
SELECT missing FROM column_checks;
