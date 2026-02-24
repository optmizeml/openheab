-- ExecutionOS v2.1 — Billing Profile. Extend subject_profiles for billing_profile.

-- Update CHECK constraint to include billing_profile
ALTER TABLE subject_profiles DROP CONSTRAINT IF EXISTS subject_profiles_profile_type_check;
ALTER TABLE subject_profiles ADD CONSTRAINT subject_profiles_profile_type_check
  CHECK (profile_type IN ('payments_profile', 'subscription_profile', 'logistics_profile', 'support_profile', 'billing_profile'));

COMMENT ON COLUMN subject_profiles.profile_type IS 'v2.1: billing_profile added for Stripe → Subscription → App Access synchronization.';
