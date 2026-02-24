-- PHASE 11: System Settings (for kill switch and other system-wide settings)

CREATE TABLE IF NOT EXISTS public.system_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL UNIQUE,
  value TEXT NOT NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_system_settings_key ON public.system_settings(key);

-- RLS: Only service role can access (no user access)
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

-- No policies - only service role can access
-- This table is for system-wide settings only

-- Insert default kill switch setting
INSERT INTO public.system_settings (key, value, metadata)
VALUES (
  'kill_switch_enabled',
  'false',
  '{"description": "Emergency kill switch to disable all execution", "updated_at": "2024-01-01T00:00:00Z"}'
)
ON CONFLICT (key) DO NOTHING;
