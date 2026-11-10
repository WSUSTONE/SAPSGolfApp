-- Add best_3_of_4 to tournament_format_subtype enum
-- scoring_type is stored as plain text so no ALTER TYPE needed there

ALTER TYPE public.tournament_format_subtype ADD VALUE IF NOT EXISTS 'best_3_of_4';
