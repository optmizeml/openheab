-- Onboarding checklist tracking
-- Add onboarding completion status to identity_profiles

ALTER TABLE public.identity_profiles
  ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS onboarding_checklist JSONB DEFAULT '{
    "connect_google": false,
    "connect_slack": false,
    "run_first_sync": false,
    "review_needs_you": false,
    "set_autopilot_mode": false
  }'::jsonb;
