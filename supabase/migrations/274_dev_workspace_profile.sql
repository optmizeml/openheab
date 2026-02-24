-- V5.1 — Add dev_workspace to subject_profiles. Cursor/dev execution profile.

ALTER TABLE subject_profiles DROP CONSTRAINT IF EXISTS subject_profiles_profile_type_check;
ALTER TABLE subject_profiles ADD CONSTRAINT subject_profiles_profile_type_check
  CHECK (profile_type IN ('payments_profile', 'subscription_profile', 'logistics_profile', 'support_profile', 'billing_profile', 'dev_workspace'));

COMMENT ON COLUMN subject_profiles.profile_type IS 'V5.1: dev_workspace added for Cursor/dev execution. Systems: cursor, github, local_runtime. Action families: update_state, repair_state, comment_only.';
