-- V8 — Public Rate Limits Table
-- Track rate limits for public endpoints

CREATE TABLE IF NOT EXISTS public_rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_hash TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_public_rate_limits_ip_hash_endpoint ON public_rate_limits(ip_hash, endpoint);
CREATE INDEX idx_public_rate_limits_created_at ON public_rate_limits(created_at DESC);

-- Cleanup old entries (older than 1 hour)
CREATE OR REPLACE FUNCTION cleanup_old_rate_limits()
RETURNS void AS $$
BEGIN
  DELETE FROM public_rate_limits
  WHERE created_at < NOW() - INTERVAL '1 hour';
END;
$$ LANGUAGE plpgsql;

COMMENT ON TABLE public_rate_limits IS 'V8 public endpoint rate limiting (ip_hash only, no PII)';
