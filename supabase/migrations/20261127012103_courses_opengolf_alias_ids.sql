-- OpenGolf often lists one course more than once (Balboa Park has
-- "Balboa Municipal Golf Course" and "Eighteen Hole At Balboa Park Municipal
-- Golf Club"). opengolf_course_id stays the primary link; these are the other
-- listings that should resolve to the same SAPS course and its mapped greens.

ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS opengolf_alias_ids text[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN public.courses.opengolf_alias_ids IS
  'Other OpenGolf course ids for this course; GPS rounds started from any of them use this course''s greens.';

CREATE INDEX IF NOT EXISTS courses_opengolf_alias_ids_idx
  ON public.courses USING gin (opengolf_alias_ids);
