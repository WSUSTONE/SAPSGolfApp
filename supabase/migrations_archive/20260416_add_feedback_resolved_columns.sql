-- Add resolved columns to website_feedback table

-- Add is_resolved column
ALTER TABLE public.website_feedback
ADD COLUMN IF NOT EXISTS is_resolved BOOLEAN NOT NULL DEFAULT false;

-- Add resolved_at timestamp
ALTER TABLE public.website_feedback
ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;

-- Create index for filtering resolved/unresolved feedback
CREATE INDEX IF NOT EXISTS idx_website_feedback_is_resolved 
ON public.website_feedback (is_resolved, created_at DESC);

-- Enable RLS policies for admin operations (if not already present)
-- Policy to allow admins to update (resolve) feedback
DROP POLICY IF EXISTS "Allow admin to update feedback" ON public.website_feedback;
CREATE POLICY "Allow admin to update feedback"
  ON public.website_feedback
  FOR UPDATE
  TO authenticated
  USING (auth.jwt()->>'role' = 'admin')
  WITH CHECK (auth.jwt()->>'role' = 'admin');

-- Policy to allow admins to delete feedback
DROP POLICY IF EXISTS "Allow admin to delete feedback" ON public.website_feedback;
CREATE POLICY "Allow admin to delete feedback"
  ON public.website_feedback
  FOR DELETE
  TO authenticated
  USING (auth.jwt()->>'role' = 'admin');
