-- V8 — Organization Weekly Summaries
-- Retention engine data

CREATE TABLE IF NOT EXISTS org_weekly_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  week_start_date DATE NOT NULL,
  tasks_completed INTEGER NOT NULL DEFAULT 0,
  drifts_prevented INTEGER NOT NULL DEFAULT 0,
  stability_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  authority_upgrades INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, week_start_date)
);

CREATE INDEX idx_org_weekly_summaries_org_id ON org_weekly_summaries(organization_id);
CREATE INDEX idx_org_weekly_summaries_week_start ON org_weekly_summaries(week_start_date DESC);

COMMENT ON TABLE org_weekly_summaries IS 'V8 weekly stability summaries for retention engine';
