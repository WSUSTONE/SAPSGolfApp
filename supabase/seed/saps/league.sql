-- SAPS league row. Values match the rules previously hard-coded in the
-- handicap/index functions. Safe to re-run.
INSERT INTO public.leagues (name, slug, config, branding)
VALUES (
  'SAPS Golf Association',
  'saps',
  '{
     "timezone": "America/New_York",
     "defaultTeeGender": "men",
     "handicap": {
       "matchIndex":      { "poolSize": 20, "bestN": 8, "multiplier": 0.96, "firstYearRepeat": 3 },
       "tournamentIndex": { "bestN": 8, "multiplier": 0.96 },
       "nineHoleCourseHandicapCap": 20
     },
     "scoring": {
       "gameMaxPoints": 9,
       "matchHolePoints": { "win": 1, "halve": 0.5 },
       "noShowMatchPoints": 5,
       "divisionMinPoints": 0.5,
       "divisionStepPoints": 0.5,
       "divisionCount": 6,
       "teamBestN": 4,
       "teamSize": 6,
       "gimmeLimitFeet": 2
     }
   }'::jsonb,
  '{ "appName": "SAPS Golf", "shortName": "SAPS", "primaryColor": "#34C759", "faviconUrl": "/saps_512.png" }'::jsonb
)
ON CONFLICT (slug) DO UPDATE
  SET config = EXCLUDED.config, branding = EXCLUDED.branding;
