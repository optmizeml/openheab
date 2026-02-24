-- LAUNCH: Targeted V13 schema bundle (public schema).
-- Apply in Supabase Dashboard > SQL Editor only if db:verify reports missing tables/columns.
-- Run as a single script; idempotent (IF NOT EXISTS / ADD COLUMN IF NOT EXISTS).

-- ========== V13.4 Routines ==========
CREATE TABLE IF NOT EXISTS operator_routines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  routine_type TEXT NOT NULL
    CHECK (routine_type IN ('inbox_clean', 'billing_alignment', 'ticket_closure', 'dev_check', 'custom')),
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  schedule TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  approval_mode TEXT NOT NULL DEFAULT 'confirm_once'
    CHECK (approval_mode IN ('auto', 'confirm_once', 'always_confirm')),
  active BOOLEAN NOT NULL DEFAULT false,
  last_run_at TIMESTAMPTZ,
  next_run_at TIMESTAMPTZ,
  last_outcome TEXT
    CHECK (last_outcome IS NULL OR last_outcome IN ('no_action', 'created_approval', 'executed', 'blocked', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_operator_routines_org_active ON operator_routines(organization_id, active);
CREATE INDEX IF NOT EXISTS idx_operator_routines_org_next ON operator_routines(organization_id, next_run_at);
CREATE INDEX IF NOT EXISTS idx_operator_routines_subject ON operator_routines(subject_hash);
ALTER TABLE operator_routines ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "service_role_operator_routines" ON operator_routines FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "org_members_select_operator_routines" ON operator_routines FOR SELECT TO authenticated
    USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS routine_runs (
  id BIGSERIAL PRIMARY KEY,
  routine_id UUID NOT NULL REFERENCES operator_routines(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  ran_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decision TEXT NOT NULL
    CHECK (decision IN ('no_action', 'created_approval', 'executed', 'blocked', 'failed')),
  reason_code TEXT,
  created_approval_id UUID,
  execution_event_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_routine_runs_routine ON routine_runs(routine_id);
CREATE INDEX IF NOT EXISTS idx_routine_runs_org_ran ON routine_runs(organization_id, ran_at DESC);
ALTER TABLE routine_runs ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "service_role_routine_runs" ON routine_runs FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "org_members_select_routine_runs" ON routine_runs FOR SELECT TO authenticated
    USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ========== V13.5 Routine templates ==========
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
ALTER TABLE routine_templates ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "public_select_routine_templates" ON routine_templates FOR SELECT TO anon USING (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "public_select_routine_templates_authenticated" ON routine_templates FOR SELECT TO authenticated USING (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "service_role_routine_templates" ON routine_templates FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS routine_template_events (
  id BIGSERIAL PRIMARY KEY,
  template_code TEXT NOT NULL REFERENCES routine_templates(template_code) ON DELETE CASCADE,
  event_type TEXT NOT NULL
    CHECK (event_type IN ('viewed', 'copied', 'installed', 'install_failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  org_id_hash TEXT
);
CREATE INDEX IF NOT EXISTS idx_routine_template_events_code_created ON routine_template_events(template_code, created_at DESC);
ALTER TABLE routine_template_events ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "service_role_routine_template_events" ON routine_template_events FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS pending_template_installs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  template_code TEXT NOT NULL REFERENCES routine_templates(template_code) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 minutes')
);
CREATE INDEX IF NOT EXISTS idx_pending_template_installs_org_created ON pending_template_installs(organization_id, created_at DESC);
ALTER TABLE pending_template_installs ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "service_role_pending_template_installs" ON pending_template_installs FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "org_members_select_pending_installs" ON pending_template_installs FOR SELECT TO authenticated
    USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "org_members_delete_pending_installs" ON pending_template_installs FOR DELETE TO authenticated
    USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ========== V13.6 Template directory + creator_codes ==========
ALTER TABLE routine_templates
  ADD COLUMN IF NOT EXISTS is_listed BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS quality_score INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_featured_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS creator_code TEXT NULL;

CREATE TABLE IF NOT EXISTS creator_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id_hash TEXT NOT NULL UNIQUE,
  creator_code TEXT NOT NULL UNIQUE
    CHECK (char_length(creator_code) >= 6 AND char_length(creator_code) <= 16 AND creator_code ~ '^[A-Z0-9]+$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_creator_codes_org_hash ON creator_codes(org_id_hash);
CREATE INDEX IF NOT EXISTS idx_creator_codes_code ON creator_codes(creator_code);
ALTER TABLE creator_codes ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "service_role_creator_codes" ON creator_codes FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE routine_template_events ADD COLUMN IF NOT EXISTS ref_code TEXT NULL;
CREATE INDEX IF NOT EXISTS idx_routine_template_events_ref_created ON routine_template_events(ref_code, created_at DESC) WHERE ref_code IS NOT NULL;

-- ========== V13.7 Packs ==========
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
DO $$ BEGIN
  ALTER TABLE pack_definitions ADD CONSTRAINT pack_definitions_template_codes_length
    CHECK (array_length(template_codes, 1) >= 1 AND array_length(template_codes, 1) <= 6);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS idx_pack_definitions_listed_category ON pack_definitions(is_listed, category) WHERE is_listed = true;
CREATE INDEX IF NOT EXISTS idx_pack_definitions_listed_install ON pack_definitions(is_listed, install_count DESC) WHERE is_listed = true;
CREATE INDEX IF NOT EXISTS idx_pack_definitions_creator_code ON pack_definitions(creator_code) WHERE creator_code IS NOT NULL;
ALTER TABLE pack_definitions ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "public_select_pack_definitions" ON pack_definitions FOR SELECT TO anon USING (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "public_select_pack_definitions_auth" ON pack_definitions FOR SELECT TO authenticated USING (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "service_role_pack_definitions" ON pack_definitions FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS pack_events (
  id BIGSERIAL PRIMARY KEY,
  pack_code TEXT NOT NULL REFERENCES pack_definitions(pack_code) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('viewed', 'copied', 'installed', 'install_failed')),
  org_id_hash TEXT NULL,
  ref_code TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pack_events_pack_created ON pack_events(pack_code, created_at DESC);
ALTER TABLE pack_events ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "service_role_pack_events" ON pack_events FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS pending_pack_installs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  pack_code TEXT NOT NULL REFERENCES pack_definitions(pack_code) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 minutes')
);
CREATE INDEX IF NOT EXISTS idx_pending_pack_installs_org_created ON pending_pack_installs(organization_id, created_at DESC);
ALTER TABLE pending_pack_installs ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "service_role_pending_pack_installs" ON pending_pack_installs FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "org_members_select_pending_pack_installs" ON pending_pack_installs FOR SELECT TO authenticated
    USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "org_members_delete_pending_pack_installs" ON pending_pack_installs FOR DELETE TO authenticated
    USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ========== V13.8 Trending + featured + pack_definitions columns ==========
CREATE TABLE IF NOT EXISTS pack_trending_daily (
  pack_code TEXT NOT NULL REFERENCES pack_definitions(pack_code) ON DELETE CASCADE,
  day DATE NOT NULL,
  views INT NOT NULL DEFAULT 0,
  installs INT NOT NULL DEFAULT 0,
  shares INT NOT NULL DEFAULT 0,
  score INT NOT NULL DEFAULT 0,
  PRIMARY KEY (pack_code, day)
);
CREATE INDEX IF NOT EXISTS idx_pack_trending_daily_day_score ON pack_trending_daily(day, score DESC);
ALTER TABLE pack_trending_daily ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "service_role_pack_trending_daily" ON pack_trending_daily FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS pack_featured (
  pack_code TEXT PRIMARY KEY REFERENCES pack_definitions(pack_code) ON DELETE CASCADE,
  featured_rank INT NOT NULL DEFAULT 100,
  reason TEXT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE pack_featured ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "service_role_pack_featured" ON pack_featured FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE pack_definitions
  ADD COLUMN IF NOT EXISTS last_installed_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS installs_7d INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS shares_7d INT NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_pack_definitions_installs_7d ON pack_definitions(installs_7d DESC) WHERE is_listed = true;
CREATE INDEX IF NOT EXISTS idx_pack_definitions_shares_7d ON pack_definitions(shares_7d DESC) WHERE is_listed = true;
