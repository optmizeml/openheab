-- V7 — Organization Profile Type
-- solo | business | enterprise
-- Default new orgs = solo

ALTER TABLE organizations ADD COLUMN IF NOT EXISTS profile_type TEXT DEFAULT 'solo' CHECK (profile_type IN ('solo', 'business', 'enterprise'));

CREATE INDEX IF NOT EXISTS idx_organizations_profile_type ON organizations(profile_type);

COMMENT ON COLUMN organizations.profile_type IS 'V7 organization profile type: solo (default), business, or enterprise';
