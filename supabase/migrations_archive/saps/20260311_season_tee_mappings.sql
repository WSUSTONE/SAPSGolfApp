-- =============================================================================
-- Add flexible season tee mappings to break dependency on hardcoded tee names
-- This allows courses to use any naming convention (Championship, Regular, etc.)
-- while maintaining position-based tee assignments per season
-- =============================================================================

-- 1. Create season_tee_mappings table
CREATE TABLE IF NOT EXISTS public.season_tee_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id uuid NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  position_group integer NOT NULL CHECK (position_group IN (1, 2)), -- 1=positions 1-3, 2=positions 4-6
  tee_id uuid NOT NULL REFERENCES public.tees(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(season_id, course_id, position_group)
);

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_season_tee_mappings_season_course ON public.season_tee_mappings(season_id, course_id);
CREATE INDEX IF NOT EXISTS idx_season_tee_mappings_tee ON public.season_tee_mappings(tee_id);

-- Add comments
COMMENT ON TABLE public.season_tee_mappings IS 'Maps position groups to specific tees for each season/course combination';
COMMENT ON COLUMN public.season_tee_mappings.position_group IS '1 = positions 1-3 (harder tees), 2 = positions 4-6 (easier tees)';
COMMENT ON COLUMN public.season_tee_mappings.tee_id IS 'Direct reference to the tee record - no dependency on tee names';

-- 2. Update player_season_tee_preferences to use tee_id instead of tee_name
ALTER TABLE public.player_season_tee_preferences 
  ADD COLUMN IF NOT EXISTS preferred_tee_id uuid REFERENCES public.tees(id) ON DELETE SET NULL;

-- Add comment for new column
COMMENT ON COLUMN public.player_season_tee_preferences.preferred_tee_id IS 'Age-adjusted tee preference - direct reference to tee record';

-- 3. Create function to get tee for a player in a match
CREATE OR REPLACE FUNCTION public.get_player_tee_for_match(
  p_player_id uuid,
  p_season_id uuid,
  p_course_id uuid,
  p_position integer
)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_position_group integer;
  v_season_tee_id uuid;
  v_age_adjusted_tee_id uuid;
  v_player_pref_tee_id uuid;
  v_result_tee_id uuid;
BEGIN
  -- Determine position group (1 for positions 1-3, 2 for positions 4-6)
  IF p_position <= 3 THEN
    v_position_group := 1;
  ELSE
    v_position_group := 2;
  END IF;

  -- Get season tee mapping for this position group
  SELECT tee_id INTO v_season_tee_id
    FROM public.season_tee_mappings stm
   WHERE stm.season_id = p_season_id
     AND stm.course_id = p_course_id
     AND stm.position_group = v_position_group
   LIMIT 1;

  -- Default to season mapping if no age adjustment
  v_result_tee_id := v_season_tee_id;

  -- Check if player has age-adjusted preference
  SELECT preferred_tee_id INTO v_player_pref_tee_id
    FROM public.player_season_tee_preferences pstp
   WHERE pstp.player_id = p_player_id
     AND pstp.season_id = p_season_id
     AND pstp.use_age_adjusted_tee = true
   LIMIT 1;

  -- If player has age-adjusted preference, use that instead
  IF v_player_pref_tee_id IS NOT NULL THEN
    v_result_tee_id := v_player_pref_tee_id;
  END IF;

  RETURN v_result_tee_id;
END;
$$;

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON public.season_tee_mappings TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_player_tee_for_match TO authenticated;

-- 4. Create admin functions for managing season tee mappings
CREATE OR REPLACE FUNCTION public.admin_upsert_season_tee_mapping(
  p_season_id uuid,
  p_course_id uuid,
  p_position_group integer,
  p_tee_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mapping_id uuid;
BEGIN
  -- Validate position_group
  IF p_position_group NOT IN (1, 2) THEN
    RAISE EXCEPTION 'Position group must be 1 (positions 1-3) or 2 (positions 4-6)';
  END IF;

  -- Upsert the mapping
  INSERT INTO public.season_tee_mappings (
    season_id, course_id, position_group, tee_id, updated_at
  ) VALUES (
    p_season_id, p_course_id, p_position_group, p_tee_id, now()
  )
  ON CONFLICT (season_id, course_id, position_group)
  DO UPDATE SET
    tee_id = EXCLUDED.tee_id,
    updated_at = now()
  RETURNING id INTO v_mapping_id;

  RETURN v_mapping_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_season_tee_mapping(
  p_season_id uuid,
  p_course_id uuid,
  p_position_group integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.season_tee_mappings
   WHERE season_id = p_season_id
     AND course_id = p_course_id
     AND position_group = p_position_group;

  RETURN FOUND;
END;
$$;

-- Grant admin function permissions
GRANT EXECUTE ON FUNCTION public.admin_upsert_season_tee_mapping TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_season_tee_mapping TO authenticated;

-- 5. Create helper function to get all tee mappings for a season
CREATE OR REPLACE FUNCTION public.get_season_tee_mappings(p_season_id uuid)
RETURNS TABLE(
  course_id uuid,
  course_name text,
  position_group integer,
  tee_id uuid,
  tee_name text,
  tee_slope integer,
  tee_rating numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    c.id as course_id,
    c.name as course_name,
    stm.position_group,
    t.id as tee_id,
    t.name as tee_name,
    t.slope as tee_slope,
    t.rating as tee_rating
  FROM public.season_tee_mappings stm
  JOIN public.courses c ON c.id = stm.course_id
  JOIN public.tees t ON t.id = stm.tee_id
  WHERE stm.season_id = p_season_id
  ORDER BY c.name, stm.position_group;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_season_tee_mappings TO authenticated;
