/**
 * ATTESTATION & ENFORCEMENT LAYER
 * 
 * ExecutionOS outputs become externally verifiable operational truth
 */

-- Attestation Signing Keys: Rotatable keys for signing attestations
CREATE TABLE IF NOT EXISTS attestation_signing_keys (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  key_type TEXT NOT NULL CHECK (key_type IN ('hmac', 'rsa', 'ed25519')),
  public_key TEXT NOT NULL, -- Public key or HMAC key ID
  private_key_encrypted TEXT, -- Encrypted private key (server-side only)
  key_id TEXT NOT NULL UNIQUE, -- Unique key identifier
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  rotated_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_attestation_keys_org_id ON attestation_signing_keys(organization_id);
CREATE INDEX IF NOT EXISTS idx_attestation_keys_active ON attestation_signing_keys(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_attestation_keys_key_id ON attestation_signing_keys(key_id);

-- RLS Policies
ALTER TABLE attestation_signing_keys ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage signing keys"
  ON attestation_signing_keys FOR ALL
  USING (true);

-- Attestations: Externally verifiable operational truth
CREATE TABLE IF NOT EXISTS attestations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  protocol_id TEXT REFERENCES protocol_specs(id) ON DELETE SET NULL,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'renewal', 'refund', 'ticket', 'commitment', 'guarantee')),
  subject_reference TEXT NOT NULL, -- Reference to the subject (run ID, commitment ID, etc.)
  statement TEXT NOT NULL, -- Human-readable statement
  confidence_level DECIMAL(3, 2) NOT NULL DEFAULT 1.0 CHECK (confidence_level >= 0 AND confidence_level <= 1),
  verification_strategies JSONB DEFAULT '[]', -- Array of verification strategy descriptions
  evidence_hashes JSONB DEFAULT '[]', -- Array of evidence hash references
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  revocable BOOLEAN NOT NULL DEFAULT true,
  revoked_at TIMESTAMPTZ,
  revocation_reason TEXT,
  signature TEXT NOT NULL, -- Cryptographic signature
  signing_key_id TEXT NOT NULL REFERENCES attestation_signing_keys(key_id) ON DELETE RESTRICT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attestations_org_id ON attestations(organization_id);
CREATE INDEX IF NOT EXISTS idx_attestations_subject ON attestations(subject_type, subject_reference);
CREATE INDEX IF NOT EXISTS idx_attestations_protocol ON attestations(protocol_id) WHERE protocol_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_attestations_status ON attestations(revoked_at) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_attestations_expires ON attestations(expires_at) WHERE expires_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_attestations_issued_at ON attestations(issued_at DESC);

-- RLS Policies
ALTER TABLE attestations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view valid attestations"
  ON attestations FOR SELECT
  USING (revoked_at IS NULL AND (expires_at IS NULL OR expires_at > NOW()));

CREATE POLICY "Org members can view their attestations"
  ON attestations FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = attestations.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage attestations"
  ON attestations FOR ALL
  USING (true);

-- Attestation Revocations: Track revocation history
CREATE TABLE IF NOT EXISTS attestation_revocations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  attestation_id TEXT NOT NULL REFERENCES attestations(id) ON DELETE CASCADE,
  revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revocation_reason TEXT NOT NULL,
  revoked_by_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attestation_revocations_attestation ON attestation_revocations(attestation_id);
CREATE INDEX IF NOT EXISTS idx_attestation_revocations_revoked_at ON attestation_revocations(revoked_at DESC);

-- RLS Policies
ALTER TABLE attestation_revocations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view revocations"
  ON attestation_revocations FOR SELECT
  USING (true);

CREATE POLICY "System can manage revocations"
  ON attestation_revocations FOR ALL
  USING (true);

-- Webhook Subscriptions: Counterparties subscribe to operational truth
CREATE TABLE IF NOT EXISTS webhook_subscriptions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subscriber_organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL, -- If subscribing to another org
  webhook_url TEXT NOT NULL,
  event_types JSONB NOT NULL DEFAULT '[]', -- Array of event types to subscribe to
  secret TEXT NOT NULL, -- Webhook secret for signing
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_delivery_at TIMESTAMPTZ,
  last_delivery_status TEXT,
  failure_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_webhook_subscriptions_org_id ON webhook_subscriptions(organization_id);
CREATE INDEX IF NOT EXISTS idx_webhook_subscriptions_active ON webhook_subscriptions(is_active) WHERE is_active = true;

-- RLS Policies
ALTER TABLE webhook_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view their subscriptions"
  ON webhook_subscriptions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = webhook_subscriptions.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org admins can manage subscriptions"
  ON webhook_subscriptions FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = webhook_subscriptions.organization_id
      AND organization_members.user_id = auth.uid()
      AND organization_members.role IN ('owner', 'admin')
    )
  );

CREATE POLICY "System can manage subscriptions"
  ON webhook_subscriptions FOR ALL
  USING (true);

-- Webhook Deliveries: Track webhook delivery attempts
CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  subscription_id TEXT NOT NULL REFERENCES webhook_subscriptions(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  signature TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'delivered', 'failed', 'retrying')),
  delivered_at TIMESTAMPTZ,
  response_status INTEGER,
  response_body TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  next_retry_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_subscription ON webhook_deliveries(subscription_id);
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_status ON webhook_deliveries(status) WHERE status IN ('pending', 'retrying');
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_next_retry ON webhook_deliveries(next_retry_at) WHERE next_retry_at IS NOT NULL;

-- RLS Policies
ALTER TABLE webhook_deliveries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage deliveries"
  ON webhook_deliveries FOR ALL
  USING (true);

-- Enforcement Confirmations: Machine-readable confirmations for vendors
CREATE TABLE IF NOT EXISTS enforcement_confirmations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  attestation_id TEXT NOT NULL REFERENCES attestations(id) ON DELETE CASCADE,
  confirmation_type TEXT NOT NULL CHECK (confirmation_type IN (
    'invoice_received_confirmed',
    'renewal_cancelled_confirmed',
    'refund_acknowledged',
    'ticket_received_confirmed',
    'commitment_fulfilled_confirmed',
    'guarantee_maintained_confirmed'
  )),
  vendor_domain TEXT,
  structured_data JSONB DEFAULT '{}', -- Machine-readable confirmation data
  delivered_via TEXT CHECK (delivered_via IN ('webhook', 'email', 'portal')),
  delivered_at TIMESTAMPTZ,
  acknowledged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_enforcement_confirmations_org_id ON enforcement_confirmations(organization_id);
CREATE INDEX IF NOT EXISTS idx_enforcement_confirmations_attestation ON enforcement_confirmations(attestation_id);
CREATE INDEX IF NOT EXISTS idx_enforcement_confirmations_type ON enforcement_confirmations(confirmation_type);

-- RLS Policies
ALTER TABLE enforcement_confirmations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage confirmations"
  ON enforcement_confirmations FOR ALL
  USING (true);

-- Triggers
CREATE OR REPLACE FUNCTION update_webhook_subscriptions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_webhook_subscriptions_updated_at
  BEFORE UPDATE ON webhook_subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION update_webhook_subscriptions_updated_at();

-- Function: Check if attestation is valid
CREATE OR REPLACE FUNCTION is_attestation_valid(p_attestation_id TEXT)
RETURNS BOOLEAN AS $$
DECLARE
  v_attestation RECORD;
BEGIN
  SELECT * INTO v_attestation
  FROM attestations
  WHERE id = p_attestation_id;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Check if revoked
  IF v_attestation.revoked_at IS NOT NULL THEN
    RETURN false;
  END IF;

  -- Check if expired
  IF v_attestation.expires_at IS NOT NULL AND v_attestation.expires_at < NOW() THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$$ LANGUAGE plpgsql;
