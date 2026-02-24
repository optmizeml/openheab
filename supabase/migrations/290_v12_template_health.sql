-- V12 — Browser Template Health Monitor
-- Auto-disables templates with >20% failure rate

CREATE TABLE IF NOT EXISTS browser_template_health (
  domain TEXT PRIMARY KEY,
  failure_count_1h INTEGER NOT NULL DEFAULT 0,
  total_count_1h INTEGER NOT NULL DEFAULT 0,
  disabled BOOLEAN NOT NULL DEFAULT false,
  disabled_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_browser_template_health_disabled ON browser_template_health(disabled);
CREATE INDEX IF NOT EXISTS idx_browser_template_health_updated_at ON browser_template_health(updated_at DESC);

COMMENT ON TABLE browser_template_health IS 'V12: Tracks browser template health and auto-disables failing templates';
