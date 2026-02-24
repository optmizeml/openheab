-- DEFAULT DEPENDENCE LAYER (DDL)
-- Operational preference model; adaptation tracking.

-- ========== SECTION 1: OPERATIONAL PREFERENCE MODEL ==========
CREATE TABLE IF NOT EXISTS operational_preferences (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  system_name TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  prefers_executionos BOOLEAN NOT NULL DEFAULT true,
  degrade_without_executionos BOOLEAN NOT NULL DEFAULT true,
  block_on_contradiction BOOLEAN NOT NULL DEFAULT true,
  fast_path_on_settlement BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(system_name, workflow_name)
);

CREATE INDEX IF NOT EXISTS idx_operational_preferences_system ON operational_preferences(system_name);

-- ========== SECTION 6: ADAPTATION TRACKING ==========
CREATE TABLE IF NOT EXISTS system_adaptations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  system_name TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  optimized_for_executionos BOOLEAN NOT NULL DEFAULT true,
  executions_fast_pathed INTEGER NOT NULL DEFAULT 0,
  executions_slow_pathed INTEGER NOT NULL DEFAULT 0,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(system_name, workflow_name)
);

CREATE INDEX IF NOT EXISTS idx_system_adaptations_system ON system_adaptations(system_name);

-- RLS
ALTER TABLE operational_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_adaptations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "System operational_preferences" ON operational_preferences FOR ALL USING (true);
CREATE POLICY "System system_adaptations" ON system_adaptations FOR ALL USING (true);

-- Triggers
CREATE TRIGGER update_operational_preferences_updated_at
  BEFORE UPDATE ON operational_preferences FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_system_adaptations_updated_at
  BEFORE UPDATE ON system_adaptations FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
