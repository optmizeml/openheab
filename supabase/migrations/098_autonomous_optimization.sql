/**
 * AUTONOMOUS PRODUCT OPTIMIZATION LAYER
 * 
 * ExecutionOS automatically improves activation and retention
 * using observed behavior patterns
 */

-- PHASE 1: Learning Models
CREATE TABLE IF NOT EXISTS behavior_insights (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  insight_type TEXT NOT NULL CHECK (insight_type IN ('dropoff', 'hesitation', 'slow_value', 'confusion')),
  location TEXT NOT NULL CHECK (location IN ('connect', 'risk', 'guard_activation', 'payment')),
  confidence DECIMAL(3, 2) NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  affected_percent DECIMAL(5, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  metadata JSONB
);

CREATE INDEX IF NOT EXISTS idx_behavior_insights_type ON behavior_insights(insight_type);
CREATE INDEX IF NOT EXISTS idx_behavior_insights_location ON behavior_insights(location);
CREATE INDEX IF NOT EXISTS idx_behavior_insights_created_at ON behavior_insights(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_behavior_insights_resolved_at ON behavior_insights(resolved_at) WHERE resolved_at IS NULL;

-- RLS Policies
ALTER TABLE behavior_insights ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internal can view insights"
  ON behavior_insights FOR SELECT
  USING (true);

CREATE POLICY "System can insert insights"
  ON behavior_insights FOR INSERT
  WITH CHECK (true);

CREATE POLICY "System can update insights"
  ON behavior_insights FOR UPDATE
  USING (true);

-- PHASE 2: Adaptive Copy Variants
CREATE TABLE IF NOT EXISTS copy_variants (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  element_key TEXT NOT NULL,
  variant TEXT NOT NULL,
  performance_score DECIMAL(5, 2) DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT false,
  users_exposed INTEGER NOT NULL DEFAULT 0,
  conversions INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  archived_at TIMESTAMPTZ,
  UNIQUE(element_key, variant)
);

CREATE INDEX IF NOT EXISTS idx_copy_variants_element_key ON copy_variants(element_key);
CREATE INDEX IF NOT EXISTS idx_copy_variants_active ON copy_variants(active);
CREATE INDEX IF NOT EXISTS idx_copy_variants_performance_score ON copy_variants(performance_score DESC);

-- RLS Policies
ALTER TABLE copy_variants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internal can view variants"
  ON copy_variants FOR SELECT
  USING (true);

CREATE POLICY "System can manage variants"
  ON copy_variants FOR ALL
  WITH CHECK (true);

-- PHASE 4: Optimization Log
CREATE TABLE IF NOT EXISTS optimization_logs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  change_type TEXT NOT NULL CHECK (change_type IN ('copy_variant', 'flow_reorder', 'experiment_promoted')),
  element_key TEXT,
  old_value TEXT,
  new_value TEXT,
  improvement_percent DECIMAL(5, 2),
  users_affected INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB
);

CREATE INDEX IF NOT EXISTS idx_optimization_logs_change_type ON optimization_logs(change_type);
CREATE INDEX IF NOT EXISTS idx_optimization_logs_created_at ON optimization_logs(created_at DESC);

-- RLS Policies
ALTER TABLE optimization_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internal can view logs"
  ON optimization_logs FOR SELECT
  USING (true);

CREATE POLICY "System can insert logs"
  ON optimization_logs FOR INSERT
  WITH CHECK (true);

-- PHASE 7: System Control
CREATE TABLE IF NOT EXISTS optimizer_control (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  system_frozen BOOLEAN NOT NULL DEFAULT false,
  frozen_reason TEXT,
  frozen_at TIMESTAMPTZ,
  frozen_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(id)
);

-- Initialize control record
INSERT INTO optimizer_control (id, system_frozen) VALUES ('main', false)
ON CONFLICT (id) DO NOTHING;

-- RLS Policies
ALTER TABLE optimizer_control ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internal can view control"
  ON optimizer_control FOR SELECT
  USING (true);

CREATE POLICY "Internal can update control"
  ON optimizer_control FOR UPDATE
  USING (true);
