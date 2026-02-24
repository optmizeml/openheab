-- PHASE 9: Production Hardening
-- Tables for observability, error recovery, performance monitoring, and resilience

-- Production metrics
CREATE TABLE IF NOT EXISTS production_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  value REAL NOT NULL,
  unit TEXT NOT NULL,
  tags JSONB NOT NULL DEFAULT '{}',
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_production_metrics_name ON production_metrics(name);
CREATE INDEX idx_production_metrics_timestamp ON production_metrics(timestamp);
CREATE INDEX idx_production_metrics_tags ON production_metrics USING GIN(tags);

-- Production traces
CREATE TABLE IF NOT EXISTS production_traces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trace_id TEXT NOT NULL,
  span_id TEXT NOT NULL,
  parent_span_id TEXT,
  operation TEXT NOT NULL,
  service TEXT NOT NULL,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ,
  duration INTEGER, -- milliseconds
  tags JSONB NOT NULL DEFAULT '{}',
  logs JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_production_traces_trace_id ON production_traces(trace_id);
CREATE INDEX idx_production_traces_span_id ON production_traces(span_id);
CREATE INDEX idx_production_traces_operation ON production_traces(operation);
CREATE INDEX idx_production_traces_service ON production_traces(service);
CREATE INDEX idx_production_traces_start_time ON production_traces(start_time);

-- Production logs
CREATE TABLE IF NOT EXISTS production_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  level TEXT NOT NULL CHECK (level IN ('debug', 'info', 'warn', 'error', 'fatal')),
  message TEXT NOT NULL,
  service TEXT NOT NULL,
  trace_id TEXT,
  span_id TEXT,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  fields JSONB NOT NULL DEFAULT '{}',
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_production_logs_level ON production_logs(level);
CREATE INDEX idx_production_logs_service ON production_logs(service);
CREATE INDEX idx_production_logs_trace_id ON production_logs(trace_id);
CREATE INDEX idx_production_logs_timestamp ON production_logs(timestamp);
CREATE INDEX idx_production_logs_user_id ON production_logs(user_id);

-- Recovery attempts
CREATE TABLE IF NOT EXISTS recovery_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  service TEXT NOT NULL,
  operation TEXT NOT NULL,
  error_type TEXT NOT NULL,
  error_message TEXT NOT NULL,
  strategy_type TEXT NOT NULL,
  strategy_action TEXT NOT NULL,
  retry_count INTEGER NOT NULL DEFAULT 0,
  retry_after INTEGER, -- seconds
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_recovery_attempts_service ON recovery_attempts(service);
CREATE INDEX idx_recovery_attempts_operation ON recovery_attempts(operation);
CREATE INDEX idx_recovery_attempts_strategy_type ON recovery_attempts(strategy_type);
CREATE INDEX idx_recovery_attempts_created_at ON recovery_attempts(created_at);

-- Circuit breakers
CREATE TABLE IF NOT EXISTS circuit_breakers (
  service TEXT NOT NULL,
  operation TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('closed', 'open', 'half-open')),
  failure_count INTEGER NOT NULL DEFAULT 0,
  opened_at TIMESTAMPTZ,
  half_open_attempts INTEGER NOT NULL DEFAULT 0,
  last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (service, operation)
);

CREATE INDEX idx_circuit_breakers_state ON circuit_breakers(state);
CREATE INDEX idx_circuit_breakers_service ON circuit_breakers(service);

-- Escalation tickets
CREATE TABLE IF NOT EXISTS escalation_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  service TEXT NOT NULL,
  operation TEXT NOT NULL,
  error_type TEXT NOT NULL,
  error_message TEXT NOT NULL,
  strategy_type TEXT NOT NULL,
  strategy_action TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX idx_escalation_tickets_status ON escalation_tickets(status);
CREATE INDEX idx_escalation_tickets_priority ON escalation_tickets(priority);
CREATE INDEX idx_escalation_tickets_service ON escalation_tickets(service);
CREATE INDEX idx_escalation_tickets_created_at ON escalation_tickets(created_at);

-- Performance thresholds
CREATE TABLE IF NOT EXISTS performance_thresholds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  metric TEXT NOT NULL UNIQUE,
  warning REAL NOT NULL,
  critical REAL NOT NULL,
  "window" TEXT NOT NULL, -- e.g., '5m', '1h', '24h'
  aggregation TEXT NOT NULL CHECK (aggregation IN ('avg', 'p95', 'p99', 'max')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_performance_thresholds_metric ON performance_thresholds(metric);

-- Performance alerts
CREATE TABLE IF NOT EXISTS performance_alerts (
  id TEXT PRIMARY KEY,
  metric TEXT NOT NULL,
  threshold REAL NOT NULL,
  current_value REAL NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'warning', 'info')),
  message TEXT NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  acknowledged BOOLEAN NOT NULL DEFAULT false,
  acknowledged_at TIMESTAMPTZ
);

CREATE INDEX idx_performance_alerts_severity ON performance_alerts(severity);
CREATE INDEX idx_performance_alerts_acknowledged ON performance_alerts(acknowledged);
CREATE INDEX idx_performance_alerts_timestamp ON performance_alerts(timestamp);
CREATE INDEX idx_performance_alerts_metric ON performance_alerts(metric);

-- RLS Policies
ALTER TABLE production_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_traces ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE recovery_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE circuit_breakers ENABLE ROW LEVEL SECURITY;
ALTER TABLE escalation_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE performance_thresholds ENABLE ROW LEVEL SECURITY;
ALTER TABLE performance_alerts ENABLE ROW LEVEL SECURITY;

-- System can insert metrics/traces/logs for any user
CREATE POLICY "System can insert production metrics"
  ON production_metrics FOR INSERT
  WITH CHECK (true);

CREATE POLICY "System can insert production traces"
  ON production_traces FOR INSERT
  WITH CHECK (true);

CREATE POLICY "System can insert production logs"
  ON production_logs FOR INSERT
  WITH CHECK (true);

-- Users can view their own recovery attempts
CREATE POLICY "Users can view their own recovery attempts"
  ON recovery_attempts FOR SELECT
  USING (auth.uid() = user_id OR user_id IS NULL);

CREATE POLICY "System can insert recovery attempts"
  ON recovery_attempts FOR INSERT
  WITH CHECK (true);

-- System can manage circuit breakers
CREATE POLICY "System can manage circuit breakers"
  ON circuit_breakers FOR ALL
  USING (true);

-- Users can view their own escalation tickets
CREATE POLICY "Users can view their own escalation tickets"
  ON escalation_tickets FOR SELECT
  USING (auth.uid() = user_id OR user_id IS NULL);

CREATE POLICY "System can insert escalation tickets"
  ON escalation_tickets FOR INSERT
  WITH CHECK (true);

-- System can manage performance thresholds
CREATE POLICY "System can manage performance thresholds"
  ON performance_thresholds FOR ALL
  USING (true);

-- System can manage performance alerts
CREATE POLICY "System can manage performance alerts"
  ON performance_alerts FOR ALL
  USING (true);

-- Insert default performance thresholds
INSERT INTO performance_thresholds (metric, warning, critical, "window", aggregation)
VALUES
  ('operation.router.duration', 500, 1000, '5m', 'p95'),
  ('operation.planner.duration', 2000, 5000, '5m', 'p95'),
  ('operation.executor.duration', 3000, 10000, '5m', 'p95'),
  ('errors.total', 10, 50, '5m', 'avg'),
  ('operation.*.failure', 5, 20, '5m', 'avg')
ON CONFLICT (metric) DO NOTHING;
