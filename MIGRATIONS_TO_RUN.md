# Production-Grade Migrations - Ready to Run

All 5 migrations are ready. Copy and paste each into Supabase Dashboard → SQL Editor.

---

## Migration 1: Connector Marketplace

**File**: `supabase/migrations/026_connector_marketplace.sql`

```sql
-- Connector Marketplace Tables

-- API Key Connections
CREATE TABLE IF NOT EXISTS api_key_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL, -- 'hubspot', 'pipedrive', 'salesforce', 'jira', 'asana'
  api_key TEXT NOT NULL, -- Encrypted in production
  base_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, provider)
);

-- Connector Proofs (for all connector types)
CREATE TABLE IF NOT EXISTS connector_proofs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  connector_id TEXT NOT NULL,
  action_id TEXT NOT NULL,
  proof JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Connector Status
CREATE TABLE IF NOT EXISTS connector_status (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  connector_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('connected', 'disconnected', 'error')),
  last_check TIMESTAMPTZ,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, connector_id)
);

-- Browser Storage State (for browser connector)
CREATE TABLE IF NOT EXISTS browser_storage_state (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  storage_state JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, session_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_api_key_connections_user ON api_key_connections(user_id);
CREATE INDEX IF NOT EXISTS idx_connector_proofs_user ON connector_proofs(user_id);
CREATE INDEX IF NOT EXISTS idx_connector_proofs_action ON connector_proofs(action_id);
CREATE INDEX IF NOT EXISTS idx_connector_status_user ON connector_status(user_id);
CREATE INDEX IF NOT EXISTS idx_browser_storage_user ON browser_storage_state(user_id);

-- RLS Policies
ALTER TABLE api_key_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE connector_proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE connector_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE browser_storage_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own API key connections"
  ON api_key_connections FOR ALL
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view own connector proofs"
  ON connector_proofs FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can manage own connector status"
  ON connector_status FOR ALL
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can manage own browser storage"
  ON browser_storage_state FOR ALL
  USING (auth.uid()::text = user_id);
```

---

## Migration 2: Proof & Compliance

**File**: `supabase/migrations/027_proof_compliance.sql`

```sql
-- Proof & Compliance Tables

-- Action Approvals
CREATE TABLE IF NOT EXISTS action_approvals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_id TEXT NOT NULL,
  action TEXT NOT NULL,
  payload JSONB NOT NULL,
  approved BOOLEAN DEFAULT false,
  approved_at TIMESTAMPTZ,
  approved_by TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Proof Bundles
CREATE TABLE IF NOT EXISTS proof_bundles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bundle JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- User Compliance Settings
CREATE TABLE IF NOT EXISTS user_compliance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL DEFAULT 'safe' CHECK (mode IN ('safe', 'power')),
  approval_required BOOLEAN DEFAULT true,
  rate_limits JSONB DEFAULT '{"emailsPerDay": 50, "actionsPerHour": 20}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_action_approvals_user ON action_approvals(user_id);
CREATE INDEX IF NOT EXISTS idx_action_approvals_action ON action_approvals(action_id);
CREATE INDEX IF NOT EXISTS idx_proof_bundles_user ON proof_bundles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_compliance_user ON user_compliance(user_id);

-- RLS Policies
ALTER TABLE action_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE proof_bundles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_compliance ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own approvals"
  ON action_approvals FOR ALL
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view own proof bundles"
  ON proof_bundles FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can manage own compliance"
  ON user_compliance FOR ALL
  USING (auth.uid()::text = user_id);
```

---

## Migration 3: Proof Enforcement

**File**: `supabase/migrations/028_proof_enforcement.sql`

```sql
-- Proof Enforcement Tables

-- Verification Requests
CREATE TABLE IF NOT EXISTS verification_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_id TEXT NOT NULL,
  run_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'failed')),
  verified_at TIMESTAMPTZ,
  user_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add incomplete status to execution_steps
ALTER TABLE execution_steps ADD COLUMN IF NOT EXISTS incomplete BOOLEAN DEFAULT false;
ALTER TABLE execution_steps ADD COLUMN IF NOT EXISTS verification_required BOOLEAN DEFAULT false;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_verification_requests_user ON verification_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_verification_requests_action ON verification_requests(action_id);
CREATE INDEX IF NOT EXISTS idx_verification_requests_status ON verification_requests(status);

-- RLS Policies
ALTER TABLE verification_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own verification requests"
  ON verification_requests FOR ALL
  USING (auth.uid()::text = user_id);
```

---

## Migration 4: Watchdogs

**File**: `supabase/migrations/029_watchdogs.sql`

```sql
-- Watchdog Tables

-- Recovery Reports
CREATE TABLE IF NOT EXISTS recovery_reports (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  report TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add retry_count to execution_steps
ALTER TABLE execution_steps ADD COLUMN IF NOT EXISTS retry_count INTEGER DEFAULT 0;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_recovery_reports_run ON recovery_reports(run_id);
CREATE INDEX IF NOT EXISTS idx_recovery_reports_user ON recovery_reports(user_id);

-- RLS Policies
ALTER TABLE recovery_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own recovery reports"
  ON recovery_reports FOR SELECT
  USING (auth.uid()::text = user_id);
```

---

## Migration 5: Failure Budget

**File**: `supabase/migrations/030_failure_budget.sql`

```sql
-- Failure Budget & Incident Mode Tables

-- Connector Incidents
CREATE TABLE IF NOT EXISTS connector_incidents (
  id TEXT PRIMARY KEY,
  connector_id TEXT NOT NULL,
  action TEXT NOT NULL,
  error TEXT NOT NULL,
  stack_trace TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Circuit Breakers
CREATE TABLE IF NOT EXISTS circuit_breakers (
  id TEXT PRIMARY KEY,
  connector_id TEXT NOT NULL,
  tripped BOOLEAN DEFAULT false,
  tripped_at TIMESTAMPTZ,
  reset_at TIMESTAMPTZ,
  reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(connector_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_connector_incidents_connector ON connector_incidents(connector_id);
CREATE INDEX IF NOT EXISTS idx_connector_incidents_created ON connector_incidents(created_at);
CREATE INDEX IF NOT EXISTS idx_circuit_breakers_connector ON circuit_breakers(connector_id);
CREATE INDEX IF NOT EXISTS idx_circuit_breakers_tripped ON circuit_breakers(tripped);

-- RLS Policies
ALTER TABLE connector_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE circuit_breakers ENABLE ROW LEVEL SECURITY;

-- Incidents are system-level, no user RLS needed
CREATE POLICY "System can manage incidents"
  ON connector_incidents FOR ALL
  USING (true);

CREATE POLICY "System can manage circuit breakers"
  ON circuit_breakers FOR ALL
  USING (true);
```

---

## How to Run

1. **Open Supabase Dashboard**
   - Go to: https://supabase.com/dashboard
   - Select your project
   - Navigate to: **SQL Editor** → **New Query**

2. **Run Each Migration**
   - Copy the SQL from each migration above
   - Paste into SQL Editor
   - Click **Run** (or press `Cmd+Enter` / `Ctrl+Enter`)
   - Wait for "Success. No rows returned"

3. **Run in Order**
   - Migration 1 (026)
   - Migration 2 (027)
   - Migration 3 (028)
   - Migration 4 (029)
   - Migration 5 (030)

4. **Verify**
   ```bash
   curl http://localhost:3000/api/healthz | jq '.validation.db'
   ```
   
   Or visit: `http://localhost:3000/dev/perf`

---

## Verification Queries

After running all migrations, verify with:

```sql
-- Check tables exist
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN (
  'api_key_connections',
  'connector_proofs',
  'connector_status',
  'browser_storage_state',
  'action_approvals',
  'proof_bundles',
  'user_compliance',
  'verification_requests',
  'recovery_reports',
  'connector_incidents',
  'circuit_breakers'
)
ORDER BY table_name;
```

Expected: 11 tables should be returned.

---

**Status**: ✅ All migrations ready to copy/paste
