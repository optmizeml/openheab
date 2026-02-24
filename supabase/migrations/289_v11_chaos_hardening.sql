-- V11 — Chaos Hardening Tables
-- Domain template disabled tracking, security events, feed entries

-- Domain template disabled tracking
CREATE TABLE IF NOT EXISTS domain_template_disabled (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  disabled_until TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, domain)
);

CREATE INDEX IF NOT EXISTS idx_domain_template_disabled_org_domain ON domain_template_disabled(organization_id, domain);
CREATE INDEX IF NOT EXISTS idx_domain_template_disabled_until ON domain_template_disabled(disabled_until);

COMMENT ON TABLE domain_template_disabled IS 'V11: Tracks disabled domain templates after layout drift';

-- Security events (hashed org_id only, no PII)
CREATE TABLE IF NOT EXISTS security_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id_hash TEXT NOT NULL,
  event_type TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_security_events_org_hash ON security_events(org_id_hash);
CREATE INDEX IF NOT EXISTS idx_security_events_type ON security_events(event_type);
CREATE INDEX IF NOT EXISTS idx_security_events_created_at ON security_events(created_at DESC);

COMMENT ON TABLE security_events IS 'V11: Security event audit (org_id_hash only, no PII)';

-- Feed entries (for stability improvements and drift prevention)
CREATE TABLE IF NOT EXISTS feed_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_hash TEXT NOT NULL,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('stability_improved', 'drift_prevented', 'system_notice')),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_feed_entries_org_subject ON feed_entries(organization_id, subject_hash);
CREATE INDEX IF NOT EXISTS idx_feed_entries_type ON feed_entries(entry_type);
CREATE INDEX IF NOT EXISTS idx_feed_entries_created_at ON feed_entries(created_at DESC);

COMMENT ON TABLE feed_entries IS 'V11: Rate-limited feed entries for stability and drift prevention';
