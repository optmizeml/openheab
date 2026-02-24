-- PHASE 2: Permission Engine
-- Manages permission scopes, constraints, and consent

-- Permission Grants: User permissions for specific scopes
CREATE TABLE IF NOT EXISTS public.permission_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  
  scope TEXT NOT NULL CHECK (scope IN (
    'email_send', 'email_read',
    'calendar_write', 'calendar_read',
    'crm_read', 'crm_write',
    'payments_read', 'payments_write',
    'ads_manage',
    'social_post',
    'file_upload',
    'web_operator',
    'browser_automation',
    'api_access'
  )),
  
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  
  constraints JSONB DEFAULT '[]', -- Array of PermissionConstraint objects
  context JSONB DEFAULT '{}', -- {responsibilityId?, contractId?, reason?}
  
  approved_by TEXT NOT NULL DEFAULT 'user' CHECK (approved_by IN ('user', 'system', 'policy')),
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_permission_grants_user_id ON public.permission_grants(user_id);
CREATE INDEX idx_permission_grants_scope ON public.permission_grants(scope);
CREATE INDEX idx_permission_grants_expires_at ON public.permission_grants(expires_at) WHERE expires_at IS NOT NULL;

-- RLS Policies
ALTER TABLE public.permission_grants ENABLE ROW LEVEL SECURITY;

-- Users can only see their own grants
CREATE POLICY "Users can view own grants" ON public.permission_grants
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own grants" ON public.permission_grants
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own grants" ON public.permission_grants
  FOR UPDATE USING (auth.uid() = user_id);

-- Add auto_approve_scopes to user_preferences if not exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'user_preferences' 
    AND column_name = 'auto_approve_scopes'
  ) THEN
    ALTER TABLE public.user_preferences
    ADD COLUMN auto_approve_scopes TEXT[] DEFAULT '[]';
  END IF;
END $$;
