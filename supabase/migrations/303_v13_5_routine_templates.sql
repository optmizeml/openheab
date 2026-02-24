-- V13.5 — Shareable routine templates. Public metadata only. No PII.

CREATE TABLE IF NOT EXISTS routine_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_code TEXT NOT NULL UNIQUE
    CHECK (char_length(template_code) >= 6 AND char_length(template_code) <= 16),
  template_type TEXT NOT NULL
    CHECK (template_type IN ('inbox_clean', 'billing_alignment', 'ticket_closure', 'dev_check', 'custom')),
  schedule TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  category TEXT NOT NULL
    CHECK (category IN ('email', 'billing', 'support', 'dev', 'deploy', 'general')),
  approval_mode TEXT NOT NULL
    CHECK (approval_mode IN ('confirm_once', 'always_confirm')),
  required_system_category TEXT NOT NULL,
  title TEXT NOT NULL CHECK (char_length(title) <= 40),
  summary TEXT NOT NULL CHECK (char_length(summary) <= 80),
  why TEXT NOT NULL CHECK (char_length(why) <= 120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by_org_hash TEXT,
  share_count INT NOT NULL DEFAULT 0,
  install_count INT NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_routine_templates_type ON routine_templates(template_type);
CREATE INDEX IF NOT EXISTS idx_routine_templates_category ON routine_templates(category);

COMMENT ON TABLE routine_templates IS 'V13.5: Public routine templates. No org_id, no subject_fingerprint.';

ALTER TABLE routine_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public_select_routine_templates" ON routine_templates FOR SELECT TO anon USING (true);
CREATE POLICY "public_select_routine_templates_authenticated" ON routine_templates FOR SELECT TO authenticated USING (true);
CREATE POLICY "service_role_routine_templates" ON routine_templates FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS routine_template_events (
  id BIGSERIAL PRIMARY KEY,
  template_code TEXT NOT NULL REFERENCES routine_templates(template_code) ON DELETE CASCADE,
  event_type TEXT NOT NULL
    CHECK (event_type IN ('viewed', 'copied', 'installed', 'install_failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  org_id_hash TEXT
);

CREATE INDEX IF NOT EXISTS idx_routine_template_events_code_created ON routine_template_events(template_code, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_routine_template_events_type_created ON routine_template_events(event_type, created_at DESC);

COMMENT ON TABLE routine_template_events IS 'V13.5: Append-only template events. org_id_hash only for installed/install_failed. Service_role only.';

ALTER TABLE routine_template_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_routine_template_events" ON routine_template_events FOR ALL TO service_role USING (true) WITH CHECK (true);
