-- Extend public.users.role to support 'inventory' role.
-- Run this in Supabase SQL Editor if your users table already exists.
-- Safe to run multiple times.

DO $$
DECLARE
  constraint_name text;
BEGIN
  -- Drop any existing CHECK constraint on users.role (name varies per database).
  SELECT c.conname
    INTO constraint_name
  FROM pg_constraint c
  JOIN pg_attribute a
    ON a.attrelid = c.conrelid
   AND a.attnum = ANY (c.conkey)
  WHERE c.conrelid = 'public.users'::regclass
    AND c.contype = 'c'
    AND a.attname = 'role'
    AND pg_get_constraintdef(c.oid) ILIKE '%role%'
    AND pg_get_constraintdef(c.oid) ILIKE '%cashier%';

  IF constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.users DROP CONSTRAINT %I', constraint_name);
  END IF;

  -- Ensure the new constraint exists with inventory included.
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.users'::regclass
      AND contype = 'c'
      AND conname = 'users_role_check'
  ) THEN
    ALTER TABLE public.users
      ADD CONSTRAINT users_role_check
      CHECK (role IN ('owner', 'manager', 'cashier', 'inventory'));
  END IF;
END $$;

