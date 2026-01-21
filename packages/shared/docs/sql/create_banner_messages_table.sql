-- Banner Messages Table
-- Allows admins to create and manage banner messages that display across web and mobile apps

CREATE TABLE IF NOT EXISTS public.banner_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message text NOT NULL,
  severity text NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'success', 'warning', 'error')),
  is_active boolean NOT NULL DEFAULT true,
  start_date timestamptz,
  end_date timestamptz,
  storage_key text UNIQUE, -- Optional key for persistent dismissal
  auto_hide_duration integer, -- Milliseconds to auto-hide (null = no auto-hide)
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Add RLS policies
ALTER TABLE public.banner_messages ENABLE ROW LEVEL SECURITY;

-- Allow anyone (including anonymous) to read active banners
CREATE POLICY "Anyone can view active banners"
  ON public.banner_messages
  FOR SELECT
  USING (
    is_active = true 
    AND (start_date IS NULL OR start_date <= now())
    AND (end_date IS NULL OR end_date >= now())
  );

-- Only admins can insert/update/delete banners
-- Uses existing is_admin() function which checks player_id against admins table
CREATE POLICY "Admins can manage banners"
  ON public.banner_messages
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.player_auth_mappings pam
      WHERE pam.auth_user_id = auth.uid()
        AND public.is_admin(pam.player_id) = true
    )
  );

-- Create index for active banner queries
CREATE INDEX idx_banner_messages_active ON public.banner_messages(is_active, start_date, end_date)
  WHERE is_active = true;

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION public.update_banner_messages_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_banner_messages_updated_at
  BEFORE UPDATE ON public.banner_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.update_banner_messages_updated_at();

-- Function to get currently active banner (if any)
CREATE OR REPLACE FUNCTION public.get_active_banner()
RETURNS TABLE (
  id uuid,
  message text,
  severity text,
  storage_key text,
  auto_hide_duration integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT 
    id,
    message,
    severity,
    storage_key,
    auto_hide_duration
  FROM public.banner_messages
  WHERE is_active = true
    AND (start_date IS NULL OR start_date <= now())
    AND (end_date IS NULL OR end_date >= now())
  ORDER BY created_at DESC
  LIMIT 1;
$$;

-- Grant execute permission to all users
GRANT EXECUTE ON FUNCTION public.get_active_banner() TO authenticated, anon;

-- Add comment
COMMENT ON TABLE public.banner_messages IS 
  'Admin-managed banner messages that display across web and mobile apps. Supports scheduling, auto-hide, and persistent dismissal.';
