-- V13.7 — Starter packs (bundles of routine templates). No PII.

CREATE TABLE IF NOT EXISTS pack_definitions (
  pack_code TEXT PRIMARY KEY
    CHECK (char_length(pack_code) >= 6 AND char_length(pack_code) <= 16 AND pack_code ~ '^[A-Z0-9]+$'),
  title TEXT NOT NULL CHECK (char_length(title) <= 40),
  summary TEXT NOT NULL CHECK (char_length(summary) <= 80),
  category TEXT NOT NULL CHECK (category IN ('billing', 'email', 'support', 'dev', 'general')),
  required_system_categories TEXT[] NOT NULL,
  template_codes TEXT[] NOT NULL,
  approval_mode TEXT NOT NULL DEFAULT 'confirm_once' CHECK (approval_mode IN ('confirm_once', 'always_confirm')),
  is_listed BOOLEAN NOT NULL DEFAULT true,
  install_count INT NOT NULL DEFAULT 0,
  share_count INT NOT NULL DEFAULT 0,
  creator_code TEXT NULL
    CHECK (creator_code IS NULL OR (char_length(creator_code) >= 6 AND char_length(creator_code) <= 16 AND creator_code ~ '^[A-Z0-9]+$')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE pack_definitions ADD CONSTRAINT pack_definitions_template_codes_length
  CHECK (array_length(template_codes, 1) >= 1 AND array_length(template_codes, 1) <= 6);

CREATE INDEX IF NOT EXISTS idx_pack_definitions_listed_category ON pack_definitions(is_listed, category) WHERE is_listed = true;
CREATE INDEX IF NOT EXISTS idx_pack_definitions_listed_install ON pack_definitions(is_listed, install_count DESC) WHERE is_listed = true;
CREATE INDEX IF NOT EXISTS idx_pack_definitions_creator_code ON pack_definitions(creator_code) WHERE creator_code IS NOT NULL;

COMMENT ON TABLE pack_definitions IS 'V13.7: Public pack metadata. No org_id, no subject fields.';

ALTER TABLE pack_definitions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public_select_pack_definitions" ON pack_definitions FOR SELECT TO anon USING (true);
CREATE POLICY "public_select_pack_definitions_auth" ON pack_definitions FOR SELECT TO authenticated USING (true);
CREATE POLICY "service_role_pack_definitions" ON pack_definitions FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS pack_events (
  id BIGSERIAL PRIMARY KEY,
  pack_code TEXT NOT NULL REFERENCES pack_definitions(pack_code) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('viewed', 'copied', 'installed', 'install_failed')),
  org_id_hash TEXT NULL,
  ref_code TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pack_events_pack_created ON pack_events(pack_code, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pack_events_type_created ON pack_events(event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pack_events_ref_created ON pack_events(ref_code, created_at DESC) WHERE ref_code IS NOT NULL;

COMMENT ON TABLE pack_events IS 'V13.7: Append-only. org_id_hash only for installed/install_failed. Service_role only.';

ALTER TABLE pack_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_pack_events" ON pack_events FOR ALL TO service_role USING (true) WITH CHECK (true);
