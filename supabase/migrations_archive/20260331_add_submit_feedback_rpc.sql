-- Update submit_feedback RPC to support both web and mobile patterns
-- Web: provides p_email (optional)
-- Mobile: provides p_player_id and p_player_name (captured from AuthContext)

-- First, add player_id column to website_feedback if not exists
ALTER TABLE website_feedback 
ADD COLUMN IF NOT EXISTS player_id UUID REFERENCES players(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS player_name TEXT;

-- Create index for player_id lookups
CREATE INDEX IF NOT EXISTS idx_website_feedback_player_id ON website_feedback(player_id);

-- Update the submit_feedback function to handle both web and mobile
CREATE OR REPLACE FUNCTION submit_feedback(
  p_message TEXT,
  p_email TEXT DEFAULT NULL,
  p_category TEXT DEFAULT NULL,
  p_user_agent TEXT DEFAULT NULL,
  p_ip_hash TEXT DEFAULT NULL,
  p_metadata JSONB DEFAULT NULL,
  p_source TEXT DEFAULT 'web',
  p_player_id UUID DEFAULT NULL,
  p_player_name TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_id UUID;
  v_player_name TEXT;
BEGIN
  -- Get current user ID if authenticated
  v_user_id := auth.uid();
  
  -- Validate message is not empty
  IF p_message IS NULL OR TRIM(p_message) = '' THEN
    RAISE EXCEPTION 'Feedback message is required';
  END IF;

  -- Determine player name: use provided player_name, or look it up from players table
  IF p_player_id IS NOT NULL THEN
    -- Mobile flow: use provided player_name or fetch from players table
    IF p_player_name IS NOT NULL AND TRIM(p_player_name) != '' THEN
      v_player_name := TRIM(p_player_name);
    ELSE
      SELECT name INTO v_player_name FROM players WHERE id = p_player_id;
    END IF;
  ELSE
    -- Web flow: no player_id, just use email or anonymous
    v_player_name := NULL;
  END IF;

  -- Insert feedback record
  INSERT INTO website_feedback (
    user_id,
    player_id,
    player_name,
    email,
    category,
    message,
    user_agent,
    ip_hash,
    metadata,
    created_at
  ) VALUES (
    v_user_id,
    p_player_id,
    v_player_name,
    NULLIF(TRIM(COALESCE(p_email, '')), ''),
    p_category,
    TRIM(p_message),
    p_user_agent,
    p_ip_hash,
    COALESCE(p_metadata, '{}'::jsonb),
    NOW()
  );
END;
$$;

-- Also update get_website_feedback to return player_name if available
CREATE OR REPLACE FUNCTION get_website_feedback(p_limit INTEGER DEFAULT 100)
RETURNS TABLE (
  id UUID,
  created_at TIMESTAMPTZ,
  user_id UUID,
  player_id UUID,
  player_name TEXT,
  email TEXT,
  category TEXT,
  message TEXT,
  user_agent TEXT,
  ip_hash TEXT,
  metadata JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Check if user is admin
  IF NOT EXISTS (
    SELECT 1 FROM admins a 
    JOIN player_auth_mappings pam ON a.player_id = pam.player_id 
    WHERE pam.auth_user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Unauthorized: admin access required';
  END IF;

  RETURN QUERY
  SELECT 
    wf.id,
    wf.created_at,
    wf.user_id,
    wf.player_id,
    wf.player_name,
    wf.email,
    wf.category,
    wf.message,
    wf.user_agent,
    wf.ip_hash,
    wf.metadata
  FROM website_feedback wf
  ORDER BY wf.created_at DESC
  LIMIT p_limit;
END;
$$;

COMMENT ON FUNCTION submit_feedback IS 'Submits user feedback from web or mobile. Mobile provides p_player_id/p_player_name, web provides p_email.';
COMMENT ON FUNCTION get_website_feedback IS 'Returns feedback entries for admin review. Includes player_name for mobile submissions.';
