-- V12.2: System Usage Memory Table
-- Stores successful system usage to enable intelligent auto-selection

CREATE TABLE IF NOT EXISTS system_usage_memory (
  org_id TEXT NOT NULL,
  category TEXT NOT NULL,
  system_id TEXT NOT NULL,
  usage_count INTEGER NOT NULL DEFAULT 0,
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  confidence_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (org_id, category, system_id)
);

CREATE INDEX IF NOT EXISTS idx_system_memory_org_category ON system_usage_memory(org_id, category);
CREATE INDEX IF NOT EXISTS idx_system_memory_confidence ON system_usage_memory(org_id, category, confidence_score DESC);
CREATE INDEX IF NOT EXISTS idx_system_memory_last_used ON system_usage_memory(org_id, category, last_used_at DESC);

-- Never store tokens, secrets, or PII in this table
-- Only stores: org_id, category, system_id, usage metrics
