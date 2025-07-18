-- Function to get tee data for handicap calculations with elevated permissions
-- This bypasses RLS policies to allow test data helpers to access tee information

CREATE OR REPLACE FUNCTION get_tee_data(p_course_id UUID, p_tee_color TEXT DEFAULT 'Blue')
RETURNS TABLE(
    id uuid,
    name text,
    color text,
    slope integer,
    rating numeric,
    course_id uuid,
    created_at timestamp with time zone,
    updated_at timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        t.id,
        t.name,
        t.color,
        t.slope,
        t.rating,
        t.course_id,
        t.created_at,
        t.updated_at
    FROM tees t
    WHERE t.course_id = p_course_id
    AND t.course_id IS NOT NULL
    ORDER BY 
        CASE 
            WHEN LOWER(t.color) = LOWER(p_tee_color) THEN 1
            WHEN LOWER(t.color) LIKE '%' || LOWER(p_tee_color) || '%' THEN 2
            ELSE 3
        END,
        t.created_at ASC
    LIMIT 1;
END;
$$;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION get_tee_data(UUID, TEXT) TO authenticated;

-- Function to get all tees for a course (for handicap calculation)
CREATE OR REPLACE FUNCTION get_course_tees(p_course_id UUID)
RETURNS TABLE(
    id uuid,
    name text,
    color text,
    slope integer,
    rating numeric,
    course_id uuid,
    created_at timestamp with time zone,
    updated_at timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        t.id,
        t.name,
        t.color,
        t.slope,
        t.rating,
        t.course_id,
        t.created_at,
        t.updated_at
    FROM tees t
    WHERE t.course_id = p_course_id
    AND t.course_id IS NOT NULL
    ORDER BY t.color, t.created_at ASC;
END;
$$;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION get_course_tees(UUID) TO authenticated;
