-- Fix create_banner_message runtime error by returning inserted rows correctly.
-- Previous function used INSERT ... RETURNING * in plpgsql without RETURN QUERY,
-- which raises "query has no destination for result data" when called via RPC.

CREATE OR REPLACE FUNCTION public.create_banner_message(
  p_message TEXT,
  p_severity TEXT DEFAULT 'info',
  p_is_active BOOLEAN DEFAULT true,
  p_start_date TIMESTAMPTZ DEFAULT NULL,
  p_end_date TIMESTAMPTZ DEFAULT NULL,
  p_storage_key TEXT DEFAULT NULL,
  p_auto_hide_duration INTEGER DEFAULT NULL
) RETURNS SETOF public.banner_messages
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
  RETURN QUERY
  INSERT INTO public.banner_messages (
    message,
    severity,
    is_active,
    start_date,
    end_date,
    storage_key,
    auto_hide_duration
  )
  VALUES (
    p_message,
    p_severity,
    p_is_active,
    p_start_date,
    p_end_date,
    p_storage_key,
    p_auto_hide_duration
  )
  RETURNING *;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_banner_message(TEXT, TEXT, BOOLEAN, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, INTEGER)
TO authenticated;
