-- Create a trigger to post banner updates to Discord
-- This trigger calls the discord-banner-trigger Edge Function

-- RPC to update a banner safely (used by admin UI)
CREATE OR REPLACE FUNCTION public.update_banner_message(
  p_id UUID,
  p_message TEXT,
  p_severity TEXT,
  p_is_active BOOLEAN,
  p_start_date TIMESTAMPTZ,
  p_end_date TIMESTAMPTZ,
  p_storage_key TEXT,
  p_auto_hide_duration INTEGER
)
RETURNS SETOF banner_messages
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
  RETURN QUERY
  UPDATE public.banner_messages
  SET
    message = p_message,
    severity = p_severity,
    is_active = p_is_active,
    start_date = p_start_date,
    end_date = p_end_date,
    storage_key = p_storage_key,
    auto_hide_duration = p_auto_hide_duration,
    updated_at = NOW()
  WHERE id = p_id
  RETURNING *;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_banner_message(UUID, TEXT, TEXT, BOOLEAN, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, INTEGER)
TO authenticated;

-- Create a function to call the Edge Function
CREATE OR REPLACE FUNCTION call_discord_banner_trigger()
RETURNS TRIGGER AS $$
DECLARE
  function_url CONSTANT TEXT := 'https://sqqpnlotyyootgdjzqkz.supabase.co/functions/v1/discord-banner-trigger';
  function_secret CONSTANT TEXT := current_setting('app.settings.discord_banner_function_secret', true);
  payload JSONB;
  request_id BIGINT;
  http_status INTEGER;
  response_body TEXT;
  cursor_http REFCURSOR;
BEGIN
  RAISE LOG 'Discord banner trigger firing for banner %', NEW.id;
  IF NEW.is_active AND NEW.message IS NOT NULL THEN
    payload := jsonb_build_object(
      'record', row_to_json(NEW),
      'old_record', CASE WHEN TG_OP = 'UPDATE' THEN row_to_json(OLD) ELSE NULL END,
      'channel', 'announcements',
      'secret', function_secret
    );
 
PERFORM net.http_post(
  function_url,
  payload,
  '{}'::jsonb,
  '{"content-type": "application/json"}'::jsonb,
  5000
);
RAISE LOG 'pg_net request sent for banner %', NEW.id;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- Create trigger for banner changes
DROP TRIGGER IF EXISTS trg_banner_messages_discord ON public.banner_messages;
CREATE TRIGGER trg_banner_messages_discord
  AFTER INSERT OR UPDATE ON public.banner_messages
  FOR EACH ROW
  EXECUTE FUNCTION call_discord_banner_trigger();

-- Note: Make sure the pg_net extension is enabled in your Supabase project
-- You can enable it in the Supabase Dashboard under Database > Extensions
CREATE OR REPLACE FUNCTION public.create_banner_message(
  p_message TEXT,
  p_severity TEXT DEFAULT 'info',
  p_is_active BOOLEAN DEFAULT true,
  p_start_date TIMESTAMPTZ DEFAULT NULL,
  p_end_date TIMESTAMPTZ DEFAULT NULL,
  p_storage_key TEXT DEFAULT NULL,
  p_auto_hide_duration INTEGER DEFAULT NULL
) RETURNS SETOF banner_messages
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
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

GRANT EXECUTE ON FUNCTION public.create_banner_message TO authenticated;