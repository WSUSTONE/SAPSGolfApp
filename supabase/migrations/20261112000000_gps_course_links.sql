-- GPS course links: OpenGolf fields on courses, approved green positions per hole, admin update on courses.

CREATE OR REPLACE FUNCTION public.is_app_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.player_auth_mappings m
    JOIN public.admins a ON a.player_id = m.player_id
    WHERE m.auth_user_id = auth.uid()
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_app_admin() TO authenticated;

ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS opengolf_course_id text,
  ADD COLUMN IF NOT EXISTS latitude double precision,
  ADD COLUMN IF NOT EXISTS longitude double precision;

CREATE INDEX IF NOT EXISTS courses_opengolf_course_id_idx
  ON public.courses (opengolf_course_id);

CREATE TABLE IF NOT EXISTS public.course_greens (
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  hole_number integer NOT NULL CHECK (hole_number BETWEEN 1 AND 99),
  par integer,
  green_lat double precision NOT NULL,
  green_lng double precision NOT NULL,
  gap_meters integer,
  source text NOT NULL DEFAULT 'openstreetmap',
  source_green_id bigint,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved')),
  imported_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (course_id, hole_number)
);

ALTER TABLE public.course_greens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read approved course greens" ON public.course_greens;
CREATE POLICY "Authenticated users read approved course greens"
  ON public.course_greens FOR SELECT
  TO authenticated
  USING (status = 'approved' OR is_app_admin());

DROP POLICY IF EXISTS "Admins manage course greens" ON public.course_greens;
CREATE POLICY "Admins manage course greens"
  ON public.course_greens FOR ALL
  TO authenticated
  USING (is_app_admin())
  WITH CHECK (is_app_admin());

GRANT SELECT ON public.course_greens TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.course_greens TO authenticated;

DROP POLICY IF EXISTS "Admins update courses" ON public.courses;
CREATE POLICY "Admins update courses"
  ON public.courses FOR UPDATE
  TO authenticated
  USING (is_app_admin())
  WITH CHECK (is_app_admin());

GRANT UPDATE ON public.courses TO authenticated;

ALTER TABLE public.course_greens
  ADD COLUMN IF NOT EXISTS green_outline jsonb;

ALTER TABLE public.course_greens
  ADD COLUMN IF NOT EXISTS tee_lat double precision,
  ADD COLUMN IF NOT EXISTS tee_lng double precision;
