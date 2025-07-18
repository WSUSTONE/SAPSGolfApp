-- Fix ambiguous column reference in get_course_holes function
-- Drop the old version and recreate the correct one

DROP FUNCTION IF EXISTS public.get_course_holes(UUID, UUID);

-- Recreate the function with proper column qualification
CREATE OR REPLACE FUNCTION public.get_course_holes(
  p_course_id UUID,
  p_tee_id UUID
) RETURNS TABLE (
  id UUID,
  course TEXT,
  hole_number INTEGER,
  par INTEGER,
  yardage INTEGER,
  stroke_index INTEGER,
  created_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE,
  course_id UUID,
  tee_id UUID
) LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  -- Check if we have course_data for this course and tee
  RETURN QUERY
  SELECT 
    cd.id,
    c.name as course,
    cd.hole_number,
    cd.par,
    cd.yardage,
    cd.stroke_index,
    cd.created_at,
    cd.updated_at,
    cd.course_id,
    cd.tee_id
  FROM 
    course_data cd
    JOIN courses c ON cd.course_id = c.id
  WHERE 
    cd.course_id = p_course_id 
    AND (cd.tee_id = p_tee_id OR cd.tee_id IS NULL)
  ORDER BY 
    cd.hole_number;
    
  -- If no results, return default holes
  IF NOT FOUND THEN
    -- Get course name
    DECLARE
      v_course_name TEXT;
    BEGIN
      SELECT c.name INTO v_course_name FROM courses c WHERE c.id = p_course_id;
      
      RETURN QUERY
      SELECT 
        gen_random_uuid() as id,
        COALESCE(v_course_name, 'Unknown Course') as course,
        n as hole_number,
        CASE WHEN n IN (3, 5, 7) THEN 3 ELSE 4 END as par,
        CASE 
          WHEN n = 1 THEN 410
          WHEN n = 2 THEN 375
          WHEN n = 3 THEN 185
          WHEN n = 4 THEN 420
          WHEN n = 5 THEN 165
          WHEN n = 6 THEN 510
          WHEN n = 7 THEN 200
          WHEN n = 8 THEN 390
          WHEN n = 9 THEN 450
        END as yardage,
        n as stroke_index,
        now() as created_at,
        now() as updated_at,
        p_course_id as course_id,
        p_tee_id as tee_id
      FROM generate_series(1, 9) as n;
    END;
  END IF;
END;
$$;

-- Grant access to the function
GRANT EXECUTE ON FUNCTION public.get_course_holes TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_course_holes TO service_role;
