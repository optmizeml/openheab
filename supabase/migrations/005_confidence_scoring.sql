-- Confidence Scoring for Execute-First Behavior

ALTER TABLE public.agent_actions
  ADD COLUMN IF NOT EXISTS confidence_score NUMERIC DEFAULT 0.5 CHECK (confidence_score >= 0 AND confidence_score <= 1),
  ADD COLUMN IF NOT EXISTS confidence_reason TEXT;

-- Add index for confidence-based queries
CREATE INDEX IF NOT EXISTS idx_agent_actions_confidence ON public.agent_actions(confidence_score, risk_level);

-- Learning feedback tracking (extend existing feedback_corrections)
ALTER TABLE public.feedback_corrections
  ADD COLUMN IF NOT EXISTS pattern_match JSONB, -- Store pattern for learning
  ADD COLUMN IF NOT EXISTS confidence_impact NUMERIC; -- How much this feedback affects confidence
