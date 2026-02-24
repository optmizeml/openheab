-- Combined migration script - Run this in Supabase SQL Editor
-- This combines all migrations in order

-- ============================================
-- Migration 001: Initial Schema
-- ============================================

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

-- Identity Profiles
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

-- Basic RLS for identity_profiles
ALTER TABLE public.identity_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own identity profile" ON public.identity_profiles;
CREATE POLICY "Users can view own identity profile" ON public.identity_profiles
  FOR ALL USING (auth.uid() = user_id);

-- Note: This is a minimal fix. For full functionality, you'll need to run all migrations.
-- See supabase/migrations/ for complete migration files.
