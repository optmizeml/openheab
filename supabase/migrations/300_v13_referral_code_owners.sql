-- V13 — Referral code to org attribution (no PII)

CREATE TABLE IF NOT EXISTS v13_referral_code_owners (
  referral_code TEXT PRIMARY KEY,
  org_id_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_v13_referral_code_owners_org_hash ON v13_referral_code_owners(org_id_hash);
COMMENT ON TABLE v13_referral_code_owners IS 'V13: maps referral code to org_id_hash for attribution';
