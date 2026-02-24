-- PHASE 5: Perfect Router (Never Misroutes)
-- Tables for router verification and misroute tracking

-- Router misroutes table (for learning and analysis)
CREATE TABLE IF NOT EXISTS router_misroutes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  original_mode TEXT NOT NULL, -- 'THINK', 'PREPARE', 'EXECUTE'
  corrected_mode TEXT NOT NULL, -- 'THINK', 'PREPARE', 'EXECUTE'
  original_confidence NUMERIC NOT NULL, -- 0.0 - 1.0
  domain TEXT,
  actionability TEXT,
  reason TEXT, -- Why the misroute was detected
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_original_mode CHECK (original_mode IN ('THINK', 'PREPARE', 'EXECUTE')),
  CONSTRAINT valid_corrected_mode CHECK (corrected_mode IN ('THINK', 'PREPARE', 'EXECUTE')),
  CONSTRAINT valid_confidence CHECK (original_confidence >= 0 AND original_confidence <= 1)
);

CREATE INDEX idx_router_misroutes_user ON router_misroutes(user_id);
CREATE INDEX idx_router_misroutes_original_mode ON router_misroutes(original_mode);
CREATE INDEX idx_router_misroutes_corrected_mode ON router_misroutes(corrected_mode);
CREATE INDEX idx_router_misroutes_created ON router_misroutes(created_at);

-- Router audit log (for all routing decisions)
CREATE TABLE IF NOT EXISTS router_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  routed_mode TEXT NOT NULL, -- 'THINK', 'PREPARE', 'EXECUTE'
  verified_mode TEXT, -- 'THINK', 'PREPARE', 'EXECUTE' (after verification)
  confidence NUMERIC NOT NULL, -- 0.0 - 1.0
  domain TEXT,
  actionability TEXT,
  verified BOOLEAN NOT NULL DEFAULT false,
  misroute_detected BOOLEAN NOT NULL DEFAULT false,
  run_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_routed_mode CHECK (routed_mode IN ('THINK', 'PREPARE', 'EXECUTE')),
  CONSTRAINT valid_verified_mode CHECK (verified_mode IS NULL OR verified_mode IN ('THINK', 'PREPARE', 'EXECUTE')),
  CONSTRAINT valid_confidence CHECK (confidence >= 0 AND confidence <= 1)
);

CREATE INDEX idx_router_audit_user ON router_audit_log(user_id);
CREATE INDEX idx_router_audit_mode ON router_audit_log(routed_mode);
CREATE INDEX idx_router_audit_verified ON router_audit_log(verified);
CREATE INDEX idx_router_audit_misroute ON router_audit_log(misroute_detected);
CREATE INDEX idx_router_audit_created ON router_audit_log(created_at);

-- Router performance metrics (for tracking router accuracy)
CREATE TABLE IF NOT EXISTS router_performance_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  total_routes INTEGER NOT NULL DEFAULT 0,
  think_routes INTEGER NOT NULL DEFAULT 0,
  prepare_routes INTEGER NOT NULL DEFAULT 0,
  execute_routes INTEGER NOT NULL DEFAULT 0,
  misroutes_detected INTEGER NOT NULL DEFAULT 0,
  think_to_execute_misroutes INTEGER NOT NULL DEFAULT 0,
  execute_to_think_misroutes INTEGER NOT NULL DEFAULT 0,
  avg_confidence NUMERIC NOT NULL DEFAULT 0.0,
  verification_rate NUMERIC NOT NULL DEFAULT 0.0, -- Percentage of routes verified
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, date),
  CONSTRAINT valid_confidence CHECK (avg_confidence >= 0 AND avg_confidence <= 1),
  CONSTRAINT valid_verification_rate CHECK (verification_rate >= 0 AND verification_rate <= 1)
);

CREATE INDEX idx_router_performance_user ON router_performance_metrics(user_id);
CREATE INDEX idx_router_performance_date ON router_performance_metrics(date);

-- RLS Policies
ALTER TABLE router_misroutes ENABLE ROW LEVEL SECURITY;
ALTER TABLE router_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE router_performance_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE router_feedback ENABLE ROW LEVEL SECURITY;

-- Users can only access their own misroutes
CREATE POLICY "Users can view their own misroutes"
  ON router_misroutes FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert misroutes"
  ON router_misroutes FOR INSERT
  WITH CHECK (true); -- System can insert for any user

-- Users can only access their own audit logs
CREATE POLICY "Users can view their own audit logs"
  ON router_audit_log FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert audit logs"
  ON router_audit_log FOR INSERT
  WITH CHECK (true); -- System can insert for any user

-- Users can only access their own performance metrics
CREATE POLICY "Users can view their own performance metrics"
  ON router_performance_metrics FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can upsert performance metrics"
  ON router_performance_metrics FOR ALL
  USING (true); -- System can manage metrics for any user

-- Users can only access their own feedback
CREATE POLICY "Users can view their own feedback"
  ON router_feedback FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own feedback"
  ON router_feedback FOR INSERT
  WITH CHECK (auth.uid() = user_id);
