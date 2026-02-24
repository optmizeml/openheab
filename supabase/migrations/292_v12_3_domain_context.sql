-- V12.3: Domain Context Cache Table
-- Stores minimal domain context for passive tab routing
-- Never stores URLs, query params, cookies, or session tokens

CREATE TABLE IF NOT EXISTS domain_context_cache (
  org_id TEXT NOT NULL,
  domain TEXT NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (org_id, domain)
);

CREATE INDEX IF NOT EXISTS idx_domain_context_expires ON domain_context_cache(expires_at);

-- Auto-cleanup expired entries (run periodically)
-- DELETE FROM domain_context_cache WHERE expires_at < NOW();

-- Never store:
-- - Full URLs
-- - Query parameters
-- - Cookies
-- - Session tokens
-- - PII
