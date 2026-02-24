-- PHASE 7: Always-On Trust
-- Tables for trust violations, rollbacks, and trust signals

-- Trust violations log
CREATE TABLE IF NOT EXISTS trust_violations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  violation_type TEXT NOT NULL, -- 'constitution', 'proof', 'hallucination', 'execution'
  severity TEXT NOT NULL, -- 'critical', 'high', 'medium', 'low'
  message TEXT NOT NULL,
  context JSONB,
  layer TEXT NOT NULL, -- 'router', 'planner', 'executor', 'content'
  action_id TEXT,
  plan_id TEXT,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_violation_type CHECK (violation_type IN ('constitution', 'proof', 'hallucination', 'execution')),
  CONSTRAINT valid_severity CHECK (severity IN ('critical', 'high', 'medium', 'low')),
  CONSTRAINT valid_layer CHECK (layer IN ('router', 'planner', 'executor', 'content'))
);

CREATE INDEX idx_trust_violations_user ON trust_violations(user_id);
CREATE INDEX idx_trust_violations_type ON trust_violations(violation_type);
CREATE INDEX idx_trust_violations_severity ON trust_violations(severity);
CREATE INDEX idx_trust_violations_layer ON trust_violations(layer);
CREATE INDEX idx_trust_violations_detected ON trust_violations(detected_at);

-- Trust rollbacks log
CREATE TABLE IF NOT EXISTS trust_rollbacks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  violation_id UUID REFERENCES trust_violations(id) ON DELETE SET NULL,
  violation_type TEXT NOT NULL,
  severity TEXT NOT NULL,
  message TEXT NOT NULL,
  context JSONB,
  rollback_action TEXT,
  success BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_violation_type CHECK (violation_type IN ('constitution', 'proof', 'hallucination', 'execution')),
  CONSTRAINT valid_severity CHECK (severity IN ('critical', 'high', 'medium', 'low'))
);

CREATE INDEX idx_trust_rollbacks_user ON trust_rollbacks(user_id);
CREATE INDEX idx_trust_rollbacks_violation ON trust_rollbacks(violation_id);
CREATE INDEX idx_trust_rollbacks_created ON trust_rollbacks(created_at);

-- Trust signals (for user-facing trust indicators)
CREATE TABLE IF NOT EXISTS trust_signals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_id TEXT,
  plan_id TEXT,
  content_hash TEXT, -- Hash of content for content-level signals
  why_i_did_this TEXT,
  proof_available BOOLEAN NOT NULL DEFAULT false,
  proof_link TEXT,
  can_undo BOOLEAN NOT NULL DEFAULT false,
  undo_action TEXT,
  confidence TEXT NOT NULL DEFAULT 'medium', -- 'high', 'medium', 'low'
  uncertainty_disclosed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_confidence CHECK (confidence IN ('high', 'medium', 'low'))
);

CREATE INDEX idx_trust_signals_user ON trust_signals(user_id);
CREATE INDEX idx_trust_signals_action ON trust_signals(action_id);
CREATE INDEX idx_trust_signals_plan ON trust_signals(plan_id);

-- Hallucination detection log
CREATE TABLE IF NOT EXISTS hallucination_detections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content_hash TEXT NOT NULL, -- Hash of content that was checked
  content_preview TEXT, -- First 500 chars for reference
  detected BOOLEAN NOT NULL,
  reason TEXT,
  severity TEXT, -- 'critical', 'high', 'medium', 'low'
  examples TEXT[], -- Examples of hallucinations found
  layer TEXT NOT NULL, -- 'router', 'planner', 'executor', 'content'
  corrected BOOLEAN NOT NULL DEFAULT false,
  corrected_content_hash TEXT,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_severity CHECK (severity IS NULL OR severity IN ('critical', 'high', 'medium', 'low')),
  CONSTRAINT valid_layer CHECK (layer IN ('router', 'planner', 'executor', 'content'))
);

CREATE INDEX idx_hallucination_detections_user ON hallucination_detections(user_id);
CREATE INDEX idx_hallucination_detections_detected ON hallucination_detections(detected);
CREATE INDEX idx_hallucination_detections_layer ON hallucination_detections(layer);
CREATE INDEX idx_hallucination_detections_created ON hallucination_detections(detected_at);

-- RLS Policies
ALTER TABLE trust_violations ENABLE ROW LEVEL SECURITY;
ALTER TABLE trust_rollbacks ENABLE ROW LEVEL SECURITY;
ALTER TABLE trust_signals ENABLE ROW LEVEL SECURITY;
ALTER TABLE hallucination_detections ENABLE ROW LEVEL SECURITY;

-- Users can only access their own trust violations
CREATE POLICY "Users can view their own trust violations"
  ON trust_violations FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert trust violations"
  ON trust_violations FOR INSERT
  WITH CHECK (true); -- System can insert for any user

-- Users can only access their own rollbacks
CREATE POLICY "Users can view their own rollbacks"
  ON trust_rollbacks FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert rollbacks"
  ON trust_rollbacks FOR INSERT
  WITH CHECK (true); -- System can insert for any user

-- Users can only access their own trust signals
CREATE POLICY "Users can view their own trust signals"
  ON trust_signals FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert trust signals"
  ON trust_signals FOR INSERT
  WITH CHECK (true); -- System can insert for any user

-- Users can only access their own hallucination detections
CREATE POLICY "Users can view their own hallucination detections"
  ON hallucination_detections FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert hallucination detections"
  ON hallucination_detections FOR INSERT
  WITH CHECK (true); -- System can insert for any user
