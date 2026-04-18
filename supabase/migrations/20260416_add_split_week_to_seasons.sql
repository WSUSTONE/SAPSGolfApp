-- Add split_week_number to seasons to support split-season team scoring.
-- When set, team leaderboard scores are tracked separately per half:
--   First half:  week_number <= split_week_number
--   Second half: week_number >  split_week_number
-- Individual player points accumulate across the full season regardless.
-- NULL means no split — normal single-standing season.

ALTER TABLE public.seasons
  ADD COLUMN IF NOT EXISTS split_week_number integer;

-- Update create_season RPC to accept the new parameter.
CREATE OR REPLACE FUNCTION public.create_season(
  p_name            text,
  p_start_date      date,
  p_end_date        date      DEFAULT NULL,
  p_is_active       boolean   DEFAULT false,
  p_season_type     text      DEFAULT 'team_based',
  p_split_week_number integer DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season_id uuid;
BEGIN
  -- If activating this season, deactivate all others first
  IF p_is_active THEN
    UPDATE seasons SET is_active = false WHERE is_active = true;
  END IF;

  INSERT INTO seasons (name, start_date, end_date, is_active, season_type, split_week_number)
  VALUES (
    p_name,
    p_start_date,
    COALESCE(p_end_date, p_start_date + interval '1 year'),
    p_is_active,
    p_season_type,
    p_split_week_number
  )
  RETURNING id INTO v_season_id;

  RETURN (SELECT row_to_json(s) FROM seasons s WHERE s.id = v_season_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_season(text, date, date, boolean, text, integer) TO authenticated;

-- Update update_season RPC to accept the new parameter.
CREATE OR REPLACE FUNCTION public.update_season(
  p_id              uuid,
  p_name            text      DEFAULT NULL,
  p_start_date      date      DEFAULT NULL,
  p_end_date        date      DEFAULT NULL,
  p_is_active       boolean   DEFAULT NULL,
  p_season_type     text      DEFAULT NULL,
  p_split_week_number integer DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- If activating this season, deactivate all others first
  IF p_is_active = true THEN
    UPDATE seasons SET is_active = false WHERE is_active = true AND id <> p_id;
  END IF;

  UPDATE seasons
  SET
    name                = COALESCE(p_name,        name),
    start_date          = COALESCE(p_start_date,  start_date),
    end_date            = COALESCE(p_end_date,    end_date),
    is_active           = COALESCE(p_is_active,   is_active),
    season_type         = COALESCE(p_season_type, season_type),
    -- Allow explicitly clearing split_week_number by passing 0 (treated as NULL)
    split_week_number   = CASE
                            WHEN p_split_week_number = 0 THEN NULL
                            WHEN p_split_week_number IS NOT NULL THEN p_split_week_number
                            ELSE split_week_number
                          END,
    updated_at          = now()
  WHERE id = p_id;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Season not found');
  END IF;

  RETURN (SELECT row_to_json(s) FROM seasons s WHERE s.id = p_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_season(uuid, text, date, date, boolean, text, integer) TO authenticated;
