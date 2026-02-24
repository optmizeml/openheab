-- Action Model Updates for UX Redesign
-- Add fields needed for new Home screen: risk_level, undo_possible, user_visible_summary, user_visible_why

ALTER TABLE public.agent_actions
  ADD COLUMN IF NOT EXISTS risk_level TEXT, -- 'safe', 'sensitive', 'forbidden'
  ADD COLUMN IF NOT EXISTS undo_possible BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS user_visible_summary TEXT, -- Short "what" for UI
  ADD COLUMN IF NOT EXISTS user_visible_why TEXT; -- Short "why" for UI

-- Update status enum to include new states
-- Note: PostgreSQL doesn't support ALTER TYPE easily, so we'll just ensure these strings are handled
-- Status values now include: queued, running, executed, failed, needs_user, overridden, blocked

-- Index for filtering by status
CREATE INDEX IF NOT EXISTS idx_agent_actions_status_risk ON public.agent_actions(status, risk_level);
CREATE INDEX IF NOT EXISTS idx_agent_actions_needs_user ON public.agent_actions(user_id, status) WHERE status = 'needs_user';

-- Add autopilot setting to identity profiles
ALTER TABLE public.identity_profiles
  ADD COLUMN IF NOT EXISTS autopilot_enabled BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS autopilot_mode TEXT DEFAULT 'safe_autopilot'; -- 'safe_autopilot', 'approval_heavy', 'full_autopilot'

-- Add quiet hours to identity profiles
ALTER TABLE public.identity_profiles
  ADD COLUMN IF NOT EXISTS quiet_hours JSONB DEFAULT '{"enabled": false, "start": "22:00", "end": "08:00"}'::jsonb;
