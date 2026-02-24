-- Failure Budget & Incident Mode Tables

-- Connector Incidents
CREATE TABLE IF NOT EXISTS connector_incidents (
  id TEXT PRIMARY KEY,
  connector_id TEXT NOT NULL,
  action TEXT NOT NULL,
  error TEXT NOT NULL,
  stack_trace TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Circuit Breakers
CREATE TABLE IF NOT EXISTS circuit_breakers (
  id TEXT PRIMARY KEY,
  connector_id TEXT NOT NULL,
  tripped BOOLEAN DEFAULT false,
  tripped_at TIMESTAMPTZ,
  reset_at TIMESTAMPTZ,
  reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(connector_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_connector_incidents_connector ON connector_incidents(connector_id);
CREATE INDEX IF NOT EXISTS idx_connector_incidents_created ON connector_incidents(created_at);
CREATE INDEX IF NOT EXISTS idx_circuit_breakers_connector ON circuit_breakers(connector_id);
CREATE INDEX IF NOT EXISTS idx_circuit_breakers_tripped ON circuit_breakers(tripped);

-- RLS Policies
ALTER TABLE connector_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE circuit_breakers ENABLE ROW LEVEL SECURITY;

-- Incidents are system-level, no user RLS needed
CREATE POLICY "System can manage incidents"
  ON connector_incidents FOR ALL
  USING (true);

CREATE POLICY "System can manage circuit breakers"
  ON circuit_breakers FOR ALL
  USING (true);
