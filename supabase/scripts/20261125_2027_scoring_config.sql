-- Adds the 2027 "9 and 9" scoring rules to the SAPS league config.
-- Values match supabase/seed/saps/league.sql and docs/rules/saps-2027-nine-and-nine.md §8.
-- Safe to re-run: replaces the whole "scoring" block, other keys untouched.
BEGIN;

UPDATE public.leagues
   SET config = config || jsonb_build_object('scoring', '{
     "gameMaxPoints": 9,
     "matchHolePoints": { "win": 1, "halve": 0.5 },
     "noShowMatchPoints": 5,
     "divisionMinPoints": 0.5,
     "divisionStepPoints": 0.5,
     "divisionCount": 6,
     "teamBestN": 4,
     "teamSize": 6,
     "gimmeLimitFeet": 2
   }'::jsonb)
 WHERE slug = 'saps';

SELECT jsonb_pretty(config -> 'scoring') AS scoring FROM public.leagues WHERE slug = 'saps';

COMMIT;
