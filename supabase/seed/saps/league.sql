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
     }
   }'::jsonb,
  '{ "appName": "SAPS Golf", "shortName": "SAPS", "primaryColor": "#34C759", "faviconUrl": "/saps_512.png" }'::jsonb
)
ON CONFLICT (slug) DO UPDATE
  SET config = EXCLUDED.config, branding = EXCLUDED.branding;
