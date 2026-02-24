-- V13.6 — Template directory, creator codes, quality, attribution. No PII.

-- 1) routine_templates extensions
ALTER TABLE routine_templates
  ADD COLUMN IF NOT EXISTS is_listed BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS quality_score INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_featured_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS creator_code TEXT NULL;

ALTER TABLE routine_templates
  DROP CONSTRAINT IF EXISTS routine_templates_quality_score_range;
ALTER TABLE routine_templates
  ADD CONSTRAINT routine_templates_quality_score_range CHECK (quality_score >= 0 AND quality_score <= 100);

ALTER TABLE routine_templates
  DROP CONSTRAINT IF EXISTS routine_templates_creator_code_format;
ALTER TABLE routine_templates
  ADD CONSTRAINT routine_templates_creator_code_format CHECK (
    creator_code IS NULL OR (
      char_length(creator_code) >= 6 AND char_length(creator_code) <= 16 AND creator_code ~ '^[A-Z0-9]+$'
    )
  );

CREATE INDEX IF NOT EXISTS idx_routine_templates_listed_category ON routine_templates(is_listed, category) WHERE is_listed = true;
CREATE INDEX IF NOT EXISTS idx_routine_templates_listed_quality ON routine_templates(is_listed, quality_score DESC) WHERE is_listed = true;
CREATE INDEX IF NOT EXISTS idx_routine_templates_creator_code ON routine_templates(creator_code) WHERE creator_code IS NOT NULL;

COMMENT ON COLUMN routine_templates.is_listed IS 'V13.6: false = hidden from directory, direct link still works.';
COMMENT ON COLUMN routine_templates.quality_score IS 'V13.6: 0..100 deterministic from events.';
COMMENT ON COLUMN routine_templates.creator_code IS 'V13.6: Safe alias, not org id.';

-- 2) creator_codes table (no public read)
CREATE TABLE IF NOT EXISTS creator_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id_hash TEXT NOT NULL UNIQUE,
  creator_code TEXT NOT NULL UNIQUE
    CHECK (char_length(creator_code) >= 6 AND char_length(creator_code) <= 16 AND creator_code ~ '^[A-Z0-9]+$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_creator_codes_org_hash ON creator_codes(org_id_hash);
CREATE INDEX IF NOT EXISTS idx_creator_codes_code ON creator_codes(creator_code);

COMMENT ON TABLE creator_codes IS 'V13.6: Org hash to creator code. Server-side only. No public RLS.';

ALTER TABLE creator_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_creator_codes" ON creator_codes FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 3) routine_template_events ref_code for attribution
ALTER TABLE routine_template_events
  ADD COLUMN IF NOT EXISTS ref_code TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_routine_template_events_ref_created ON routine_template_events(ref_code, created_at DESC) WHERE ref_code IS NOT NULL;

COMMENT ON COLUMN routine_template_events.ref_code IS 'V13.6: Creator/referral attribution; validated server-side.';
