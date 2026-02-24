/**
 * GUARANTEE SYSTEM (TEMPORAL OWNERSHIP LAYER)
 * 
 * ExecutionOS maintains permanent user outcomes over time
 * A Guarantee is a standing promise continuously upheld
 */

-- Guarantees: Standing promises continuously upheld
CREATE TABLE IF NOT EXISTS guarantees (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN (
    'subscription_protection',
    'invoice_collection',
    'refund_follow_up',
    'price_monitoring',
    'account_security',
    'trial_management',
    'billing_correction',
    'support_ticket_tracking',
    'custom'
  )),
  description TEXT NOT NULL,
  scope TEXT NOT NULL, -- e.g., "all subscriptions", "all invoices", "all refunds"
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'watching', 'degraded', 'broken')),
  last_maintained_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  next_check_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '1 day',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_guarantees_user_id ON guarantees(user_id);
CREATE INDEX IF NOT EXISTS idx_guarantees_status ON guarantees(status);
CREATE INDEX IF NOT EXISTS idx_guarantees_next_check_at ON guarantees(next_check_at) WHERE status IN ('active', 'watching', 'degraded');
CREATE INDEX IF NOT EXISTS idx_guarantees_type ON guarantees(type);

-- RLS Policies
ALTER TABLE guarantees ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own guarantees"
  ON guarantees FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert guarantees"
  ON guarantees FOR INSERT
  WITH CHECK (true);

CREATE POLICY "System can update guarantees"
  ON guarantees FOR UPDATE
  USING (true);

-- Guarantee Dependencies: Track what a guarantee depends on
CREATE TABLE IF NOT EXISTS guarantee_dependencies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  guarantee_id TEXT NOT NULL REFERENCES guarantees(id) ON DELETE CASCADE,
  dependency_type TEXT NOT NULL CHECK (dependency_type IN ('connection', 'policy', 'coverage', 'responsibility')),
  dependency_id TEXT NOT NULL, -- References connectors.id, user_policies.id, coverage_surfaces.id, or responsibilities.id
  required BOOLEAN NOT NULL DEFAULT true,
  status TEXT NOT NULL DEFAULT 'healthy' CHECK (status IN ('healthy', 'weak', 'broken')),
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_guarantee_dependencies_guarantee_id ON guarantee_dependencies(guarantee_id);
CREATE INDEX IF NOT EXISTS idx_guarantee_dependencies_status ON guarantee_dependencies(status) WHERE status != 'healthy';

-- RLS Policies
ALTER TABLE guarantee_dependencies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view dependencies of their guarantees"
  ON guarantee_dependencies FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM guarantees
      WHERE guarantees.id = guarantee_dependencies.guarantee_id
      AND guarantees.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage dependencies"
  ON guarantee_dependencies FOR ALL
  USING (true);

-- Guarantee Maintenance Log: Track maintenance actions
CREATE TABLE IF NOT EXISTS guarantee_maintenance_log (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  guarantee_id TEXT NOT NULL REFERENCES guarantees(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL CHECK (action_type IN ('detected_threat', 'repaired', 'spawned_responsibility', 'escalated', 'status_changed')),
  description TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT,
  responsibility_id UUID, -- References responsibilities(id) if spawned
  goal_id UUID, -- References goals(id) if action created goal
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_guarantee_maintenance_log_guarantee_id ON guarantee_maintenance_log(guarantee_id);
CREATE INDEX IF NOT EXISTS idx_guarantee_maintenance_log_occurred_at ON guarantee_maintenance_log(occurred_at DESC);

-- RLS Policies
ALTER TABLE guarantee_maintenance_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view maintenance log of their guarantees"
  ON guarantee_maintenance_log FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM guarantees
      WHERE guarantees.id = guarantee_maintenance_log.guarantee_id
      AND guarantees.user_id = auth.uid()
    )
  );

CREATE POLICY "System can insert maintenance log"
  ON guarantee_maintenance_log FOR INSERT
  WITH CHECK (true);

-- Guarantee Suggestions: System-suggested guarantees based on behavior
CREATE TABLE IF NOT EXISTS guarantee_suggestions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  description TEXT NOT NULL,
  scope TEXT NOT NULL,
  reason TEXT NOT NULL, -- Why this guarantee is suggested
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5,
  source TEXT NOT NULL CHECK (source IN ('repeated_actions', 'learned_pattern', 'risk_signal', 'guard_created')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_guarantee_suggestions_user_id ON guarantee_suggestions(user_id);
CREATE INDEX IF NOT EXISTS idx_guarantee_suggestions_status ON guarantee_suggestions(status) WHERE status = 'pending';

-- RLS Policies
ALTER TABLE guarantee_suggestions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own guarantee suggestions"
  ON guarantee_suggestions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update their guarantee suggestions"
  ON guarantee_suggestions FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert guarantee suggestions"
  ON guarantee_suggestions FOR INSERT
  WITH CHECK (true);

-- Trigger to update updated_at for guarantees
CREATE OR REPLACE FUNCTION update_guarantees_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_guarantees_updated_at
  BEFORE UPDATE ON guarantees
  FOR EACH ROW
  EXECUTE FUNCTION update_guarantees_updated_at();
