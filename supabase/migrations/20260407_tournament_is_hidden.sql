-- Add is_hidden flag to tournaments so admins can hide completed tournaments
-- from public listings without deleting them.

ALTER TABLE public.tournaments
  ADD COLUMN IF NOT EXISTS is_hidden boolean NOT NULL DEFAULT false;
