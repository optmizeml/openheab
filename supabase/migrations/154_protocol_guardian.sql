-- PROTOCOL GUARDIAN LAYER
-- Self-auditing subsystem that continuously proves ExecutionOS behaves as a coordination protocol.
-- Authority ABOVE normal business logic.

-- ========== PROTOCOL INTEGRITY REPORTS ==========
CREATE TABLE IF NOT EXISTS protocol_integrity_reports (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL CHECK (status IN ('healthy', 'degraded', 'unsafe', 'halted')),
  breach_count INTEGER NOT NULL DEFAULT 0,
  highest_severity TEXT NOT NULL CHECK (highest_severity IN ('info', 'warning', 'critical', 'fatal')),
  report_json JSONB NOT NULL DEFAULT '{}',
  created_by_context TEXT NOT NULL CHECK (created_by_context IN ('cron', 'deploy', 'migration')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_protocol_reports_status ON protocol_integrity_reports(status);
CREATE INDEX IF NOT EXISTS idx_protocol_reports_checked ON protocol_integrity_reports(checked_at DESC);
CREATE INDEX IF NOT EXISTS idx_protocol_reports_context ON protocol_integrity_reports(created_by_context);

-- ========== SYSTEM PROTOCOL MODE ==========
-- Single row table tracking current protocol safety mode
CREATE TABLE IF NOT EXISTS system_protocol_mode (
  id TEXT PRIMARY KEY DEFAULT 'singleton',
  mode TEXT NOT NULL DEFAULT 'normal' CHECK (mode IN ('normal', 'degraded', 'unsafe', 'halted')),
  reason TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT singleton CHECK (id = 'singleton')
);

-- Initialize singleton row
INSERT INTO system_protocol_mode (id, mode, reason, updated_at)
VALUES ('singleton', 'normal', 'Initial state', NOW())
ON CONFLICT (id) DO NOTHING;

-- Trigger to update updated_at
CREATE TRIGGER update_system_protocol_mode_updated_at
  BEFORE UPDATE ON system_protocol_mode
  FOR EACH ROW
  EXECUTE FUNCTION update_autonomous_operator_updated_at();

-- RLS
ALTER TABLE protocol_integrity_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_protocol_mode ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System protocol_reports" ON protocol_integrity_reports FOR SELECT USING (true);
CREATE POLICY "System protocol_mode" ON system_protocol_mode FOR SELECT USING (true);
CREATE POLICY "System protocol_mode_update" ON system_protocol_mode FOR UPDATE USING (true);
