-- FIX: Create identity_profiles table (with error handling)
-- Run this in Supabase SQL Editor: https://supabase.com/dashboard/project/qdzmseeidiynvotgzdmp/sql/new

-- Step 1: Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Step 2: Create users table first (required for foreign key)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Step 3: Drop table if it exists (to recreate cleanly)
DROP TABLE IF EXISTS public.identity_profiles CASCADE;

-- Step 4: Create identity_profiles table
CREATE TABLE public.identity_profiles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  tone TEXT NOT NULL DEFAULT 'professional',
  communication_style TEXT,
  boundaries JSONB DEFAULT '{}'::jsonb,
  priorities JSONB DEFAULT '[]'::jsonb,
  risk_tolerance TEXT DEFAULT 'medium',
  working_hours JSONB DEFAULT '{"start": "09:00", "end": "17:00", "timezone": "UTC"}'::jsonb,
  focus_blocks JSONB DEFAULT '[]'::jsonb,
  rules JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id)
);

-- Step 5: Enable Row Level Security
ALTER TABLE public.identity_profiles ENABLE ROW LEVEL SECURITY;

-- Step 6: Drop existing policy if exists, then create new one
DROP POLICY IF EXISTS "Users can view own identity profile" ON public.identity_profiles;
CREATE POLICY "Users can view own identity profile" ON public.identity_profiles
  FOR ALL USING (auth.uid() = user_id);

-- Step 7: Create/update function for updated_at trigger
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Step 8: Create trigger for updated_at
DROP TRIGGER IF EXISTS update_identity_profiles_updated_at ON public.identity_profiles;
CREATE TRIGGER update_identity_profiles_updated_at 
  BEFORE UPDATE ON public.identity_profiles
  FOR EACH ROW 
  EXECUTE FUNCTION update_updated_at_column();

-- Step 9: Grant permissions
GRANT ALL ON public.identity_profiles TO authenticated;
GRANT ALL ON public.identity_profiles TO service_role;

-- Step 10: Verify table was created
SELECT 
  table_name, 
  table_schema 
FROM information_schema.tables 
WHERE table_schema = 'public' 
  AND table_name = 'identity_profiles';

-- If you see a row returned, the table was created successfully! ✅
