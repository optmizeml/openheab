-- Add operational_profile to user_preferences for /setup/profile (Operational Profile).
-- Stores: role_context, decision_policy, operational_priorities, communication_style.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'user_preferences' AND column_name = 'operational_profile'
  ) THEN
    ALTER TABLE public.user_preferences
    ADD COLUMN operational_profile JSONB DEFAULT '{}';
  END IF;
END $$;

COMMENT ON COLUMN public.user_preferences.operational_profile IS 'Operational Profile: role_context, decision_policy, operational_priorities, communication_style. Used by /setup/profile.';
