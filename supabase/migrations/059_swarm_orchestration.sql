-- PHASE 4: True Swarm (Parallel Agents) Support
-- Tables for storing multi-agent swarm orchestrations and results

-- Swarm orchestrations table
CREATE TABLE IF NOT EXISTS swarm_orchestrations (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  run_id UUID, -- Optional: link to an execution run
  task TEXT NOT NULL,
  agents TEXT[] NOT NULL, -- Array of agent types: ['planner', 'researcher', 'skeptic', etc.]
  status TEXT NOT NULL DEFAULT 'running', -- 'running', 'completed', 'failed', 'vetoed'
  final_score NUMERIC, -- Quality score from Quality Judge (0.0 - 1.0)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  metadata JSONB, -- Additional metadata about the orchestration
  CONSTRAINT valid_status CHECK (status IN ('running', 'completed', 'failed', 'vetoed')),
  CONSTRAINT valid_score CHECK (final_score IS NULL OR (final_score >= 0 AND final_score <= 1))
);

CREATE INDEX idx_swarm_orchestrations_user ON swarm_orchestrations(user_id);
CREATE INDEX idx_swarm_orchestrations_run ON swarm_orchestrations(run_id);
CREATE INDEX idx_swarm_orchestrations_status ON swarm_orchestrations(status);
CREATE INDEX idx_swarm_orchestrations_created ON swarm_orchestrations(created_at);

-- Agent results table
CREATE TABLE IF NOT EXISTS swarm_agent_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  orchestration_id TEXT NOT NULL REFERENCES swarm_orchestrations(id) ON DELETE CASCADE,
  agent_type TEXT NOT NULL, -- 'planner', 'researcher', 'executor', 'skeptic', 'quality_judge', 'reputation_guard'
  success BOOLEAN NOT NULL DEFAULT true,
  result JSONB, -- Agent-specific result data
  error TEXT,
  reasoning TEXT,
  position TEXT, -- 'support', 'oppose', 'neutral'
  confidence NUMERIC, -- 0.0 - 1.0
  evidence TEXT[], -- Array of evidence strings
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB,
  CONSTRAINT valid_position CHECK (position IN ('support', 'oppose', 'neutral')),
  CONSTRAINT valid_confidence CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1))
);

CREATE INDEX idx_swarm_agent_results_orchestration ON swarm_agent_results(orchestration_id);
CREATE INDEX idx_swarm_agent_results_type ON swarm_agent_results(agent_type);
CREATE INDEX idx_swarm_agent_results_position ON swarm_agent_results(position);

-- Conflicts table
CREATE TABLE IF NOT EXISTS swarm_conflicts (
  id TEXT PRIMARY KEY,
  orchestration_id TEXT NOT NULL REFERENCES swarm_orchestrations(id) ON DELETE CASCADE,
  agents TEXT[] NOT NULL, -- Array of agent types involved in conflict
  issue TEXT NOT NULL,
  resolved BOOLEAN NOT NULL DEFAULT false,
  resolution JSONB, -- { winner: agent_type, evidence: string[], reasoning: string }
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX idx_swarm_conflicts_orchestration ON swarm_conflicts(orchestration_id);
CREATE INDEX idx_swarm_conflicts_resolved ON swarm_conflicts(resolved);

-- Conflict positions (detailed positions from each agent)
CREATE TABLE IF NOT EXISTS swarm_conflict_positions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conflict_id TEXT NOT NULL REFERENCES swarm_conflicts(id) ON DELETE CASCADE,
  agent_type TEXT NOT NULL,
  position TEXT NOT NULL, -- 'support', 'oppose', 'neutral'
  evidence TEXT[] NOT NULL DEFAULT '[]',
  reasoning TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_position CHECK (position IN ('support', 'oppose', 'neutral'))
);

CREATE INDEX idx_swarm_conflict_positions_conflict ON swarm_conflict_positions(conflict_id);
CREATE INDEX idx_swarm_conflict_positions_agent ON swarm_conflict_positions(agent_type);

-- RLS Policies
ALTER TABLE swarm_orchestrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE swarm_agent_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE swarm_conflicts ENABLE ROW LEVEL SECURITY;
ALTER TABLE swarm_conflict_positions ENABLE ROW LEVEL SECURITY;

-- Users can only access their own swarm orchestrations
CREATE POLICY "Users can view their own swarm orchestrations"
  ON swarm_orchestrations FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own swarm orchestrations"
  ON swarm_orchestrations FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own swarm orchestrations"
  ON swarm_orchestrations FOR UPDATE
  USING (auth.uid() = user_id);

-- Users can only access agent results for their orchestrations
CREATE POLICY "Users can view agent results for their orchestrations"
  ON swarm_agent_results FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM swarm_orchestrations
      WHERE swarm_orchestrations.id = swarm_agent_results.orchestration_id
      AND swarm_orchestrations.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert agent results for their orchestrations"
  ON swarm_agent_results FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM swarm_orchestrations
      WHERE swarm_orchestrations.id = swarm_agent_results.orchestration_id
      AND swarm_orchestrations.user_id = auth.uid()
    )
  );

-- Users can only access conflicts for their orchestrations
CREATE POLICY "Users can view conflicts for their orchestrations"
  ON swarm_conflicts FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM swarm_orchestrations
      WHERE swarm_orchestrations.id = swarm_conflicts.orchestration_id
      AND swarm_orchestrations.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert conflicts for their orchestrations"
  ON swarm_conflicts FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM swarm_orchestrations
      WHERE swarm_orchestrations.id = swarm_conflicts.orchestration_id
      AND swarm_orchestrations.user_id = auth.uid()
    )
  );

-- Users can only access conflict positions for their orchestrations
CREATE POLICY "Users can view conflict positions for their orchestrations"
  ON swarm_conflict_positions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM swarm_conflicts
      JOIN swarm_orchestrations ON swarm_orchestrations.id = swarm_conflicts.orchestration_id
      WHERE swarm_conflicts.id = swarm_conflict_positions.conflict_id
      AND swarm_orchestrations.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert conflict positions for their orchestrations"
  ON swarm_conflict_positions FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM swarm_conflicts
      JOIN swarm_orchestrations ON swarm_orchestrations.id = swarm_conflicts.orchestration_id
      WHERE swarm_conflicts.id = swarm_conflict_positions.conflict_id
      AND swarm_orchestrations.user_id = auth.uid()
    )
  );
