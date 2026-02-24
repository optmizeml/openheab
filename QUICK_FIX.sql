-- QUICK FIX: Creates the missing identity_profiles table
-- Copy this entire file and paste into Supabase SQL Editor

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users table (extends Supabase auth.users)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Identity Profiles (THIS IS THE MISSING TABLE!)
CREATE TABLE IF NOT EXISTS public.identity_profiles (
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

-- Enable Row Level Security
ALTER TABLE public.identity_profiles ENABLE ROW LEVEL SECURITY;

-- Create policy (drop if exists first)
DROP POLICY IF EXISTS "Users can view own identity profile" ON public.identity_profiles;
CREATE POLICY "Users can view own identity profile" ON public.identity_profiles
  FOR ALL USING (auth.uid() = user_id);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

DROP TRIGGER IF EXISTS update_identity_profiles_updated_at ON public.identity_profiles;
CREATE TRIGGER update_identity_profiles_updated_at BEFORE UPDATE ON public.identity_profiles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
