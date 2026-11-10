-- Create flyers table for short-lived season documents
-- (flyers, announcements, score sheets, event notices, etc.)
-- Separate from the formal documents table (rules, bylaws, code of conduct).

CREATE TABLE IF NOT EXISTS public.flyers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_type TEXT NOT NULL,
  file_size BIGINT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.flyers ENABLE ROW LEVEL SECURITY;

-- Anyone can read active flyers
CREATE POLICY "Allow public read access to active flyers"
  ON public.flyers
  FOR SELECT
  TO public
  USING (is_active = true);

-- Admins have full access (admin check via admins + player_auth_mappings tables)
CREATE POLICY "Allow admin full access to flyers"
  ON public.flyers
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
      WHERE pam.auth_user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
      WHERE pam.auth_user_id = auth.uid()
    )
  );

-- Keep updated_at current
CREATE OR REPLACE FUNCTION update_flyers_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS flyers_updated_at ON public.flyers;
CREATE TRIGGER flyers_updated_at
  BEFORE UPDATE ON public.flyers
  FOR EACH ROW
  EXECUTE FUNCTION update_flyers_updated_at();
