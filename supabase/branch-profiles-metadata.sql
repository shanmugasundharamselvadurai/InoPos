-- Extend branch_profiles with metadata for branch setup + policies.
-- Run this in Supabase SQL Editor (safe to run multiple times).

ALTER TABLE public.branch_profiles
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

