-- Extend expenses persistence to match Expense Management UI.
-- Run this in Supabase SQL Editor (safe to run multiple times).

ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS txn_date DATE,
  ADD COLUMN IF NOT EXISTS vendor TEXT,
  ADD COLUMN IF NOT EXISTS category TEXT,
  ADD COLUMN IF NOT EXISTS payment_mode TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT,
  ADD COLUMN IF NOT EXISTS receipt_url TEXT,
  ADD COLUMN IF NOT EXISTS metadata JSONB;

-- Optional: keep a lightweight index for filtering.
CREATE INDEX IF NOT EXISTS idx_expenses_txn_date ON public.expenses(txn_date);
CREATE INDEX IF NOT EXISTS idx_expenses_status ON public.expenses(status);
