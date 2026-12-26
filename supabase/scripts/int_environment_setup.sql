-- Non-production (SAPS - INT) setup: the 2027 season as in production, ready for
-- the TEST data scripts. Run after the migrations and the seed
-- (supabase/seed/saps/*.sql). Real members are never copied to INT.
--
-- Then, in order:
--   1. Create an admin login on INT (a player row, an auth user with the same
--      email, an admins row). Kept out of this repo.
--   2. 20261202_nine_and_nine_test_data.sql   (TEST teams, week 1 played, week 2 scheduled)
--   3. 20261203_nine_and_nine_test_week3.sql  (week 3 edge cases)
--
-- Refuses to run on a database that has real league history.

BEGIN;

DO $$
DECLARE
  v_season uuid;
BEGIN
  IF EXISTS (SELECT 1 FROM public.seasons WHERE name IN ('2024', '2025', '2026'))
     OR (SELECT count(*) FROM public.players WHERE email NOT LIKE '%@saps.invalid') > 10 THEN
    RAISE EXCEPTION 'This database has real league data. int_environment_setup.sql is for SAPS - INT only.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.seasons WHERE name = 'SAPS 2027 Regular Season') THEN
    RAISE EXCEPTION 'SAPS 2027 Regular Season already exists';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.courses WHERE id = '938abb24-8b03-4104-956f-47f5958d4ecf') THEN
    RAISE EXCEPTION 'Heron Lakes courses not found: load supabase/seed/saps/*.sql first';
  END IF;

  INSERT INTO public.seasons (name, start_date, end_date, is_active, season_type, scoring_version, handicap_count_solo_rounds)
  VALUES ('SAPS 2027 Regular Season', '2027-04-05', '2027-08-09', true, 'team_based', 'nine_and_nine', false)
  RETURNING id INTO v_season;

  INSERT INTO public.season_divisions (season_id, division_number, name)
  SELECT v_season, d, 'Division ' || d FROM generate_series(1, 6) d;

  -- Same tees as production: position groups 1-3 on both Heron Lakes courses.
  INSERT INTO public.season_tee_mappings (season_id, course_id, position_group, tee_id) VALUES
    (v_season, '81c36435-0ff6-4f92-aaac-bda8faeefa90', 1, '77a22247-3e14-47dc-8553-7e6007aa16b0'),
    (v_season, '81c36435-0ff6-4f92-aaac-bda8faeefa90', 2, '66e44ecb-db7d-4987-9abd-f1659972d4f3'),
    (v_season, '81c36435-0ff6-4f92-aaac-bda8faeefa90', 3, 'ad903b59-1132-4b79-a294-784c15e54c46'),
    (v_season, '938abb24-8b03-4104-956f-47f5958d4ecf', 1, 'b98bc871-2617-4f45-82ba-19ac3442326c'),
    (v_season, '938abb24-8b03-4104-956f-47f5958d4ecf', 2, '2ff63ac2-dfa0-42be-bcce-5f03b8d9628e'),
    (v_season, '938abb24-8b03-4104-956f-47f5958d4ecf', 3, '3040a0d2-31f7-4fee-8e0c-f14bd8b3b36e');

  RAISE NOTICE 'SAPS 2027 Regular Season created on INT: %', v_season;
END $$;

SELECT s.name, s.is_active, s.scoring_version,
       (SELECT count(*) FROM public.season_divisions d WHERE d.season_id = s.id) AS divisions,
       (SELECT count(*) FROM public.season_tee_mappings m WHERE m.season_id = s.id) AS tee_mappings
  FROM public.seasons s WHERE s.name = 'SAPS 2027 Regular Season';

COMMIT;
