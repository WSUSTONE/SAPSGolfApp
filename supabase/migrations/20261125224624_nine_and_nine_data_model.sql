-- 2027 "9 and 9" scoring data model.
-- Spec: docs/rules/saps-2027-nine-and-nine.md. Existing seasons stay on
-- 'classic' scoring; nothing here changes their data.

-- ── Scoring version per season ─────────────────────────────────────────────
ALTER TABLE public.seasons
  ADD COLUMN IF NOT EXISTS scoring_version text NOT NULL DEFAULT 'classic';

ALTER TABLE public.seasons
  DROP CONSTRAINT IF EXISTS seasons_scoring_version_check;
ALTER TABLE public.seasons
  ADD CONSTRAINT seasons_scoring_version_check
  CHECK (scoring_version IN ('classic', 'nine_and_nine'));

-- ── Divisions ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.season_divisions (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id       uuid        NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  division_number integer     NOT NULL CHECK (division_number BETWEEN 1 AND 20),
  name            text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (season_id, division_number),
  UNIQUE (id, season_id)
);

CREATE TABLE IF NOT EXISTS public.season_division_players (
  division_id uuid        NOT NULL,
  season_id   uuid        NOT NULL,
  player_id   uuid        NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (division_id, player_id),
  -- A player is in one division per season.
  UNIQUE (season_id, player_id),
  -- Keeps season_id consistent with the division's season.
  FOREIGN KEY (division_id, season_id)
    REFERENCES public.season_divisions (id, season_id) ON DELETE CASCADE
);

-- ── One row per player per season week ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.player_round_entries (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id        uuid        NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  week_number      integer     NOT NULL CHECK (week_number > 0),
  player_id        uuid        NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  division_id      uuid        REFERENCES public.season_divisions(id) ON DELETE SET NULL,
  match_id         uuid        REFERENCES public.matches(id) ON DELETE SET NULL,
  player_match_id  uuid        REFERENCES public.player_matches(id) ON DELETE SET NULL,
  opponent_id      uuid        REFERENCES public.players(id) ON DELETE SET NULL,
  -- played: match against an opponent; solo: no opponent; forfeit: did not play.
  status           text        NOT NULL CHECK (status IN ('played', 'solo', 'forfeit')),
  played_on        date,
  tee_id           uuid        REFERENCES public.tees(id) ON DELETE SET NULL,
  gross_score      integer,
  net_score        numeric,
  handicap_used    numeric,
  -- Filled in by the week finalize step (#176).
  match_points     numeric,
  division_place   integer,
  division_points  numeric,
  weekly_score     numeric,
  finalized_at     timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (season_id, week_number, player_id),
  CHECK (status <> 'forfeit' OR (gross_score IS NULL AND net_score IS NULL)),
  CHECK (status <> 'solo' OR opponent_id IS NULL)
);

CREATE INDEX IF NOT EXISTS player_round_entries_player_idx
  ON public.player_round_entries (player_id, played_on);
CREATE INDEX IF NOT EXISTS player_round_entries_division_week_idx
  ON public.player_round_entries (season_id, week_number, division_id);
CREATE INDEX IF NOT EXISTS player_round_entries_match_idx
  ON public.player_round_entries (match_id);

-- ── updated_at triggers ────────────────────────────────────────────────────
CREATE OR REPLACE TRIGGER trg_season_divisions_updated_at
  BEFORE UPDATE ON public.season_divisions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_player_round_entries_updated_at
  BEFORE UPDATE ON public.player_round_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ── RLS: everyone signed in can read (standings are league-wide);
--    admins write. Player score entry goes through RPCs (#178). ────────────
ALTER TABLE public.season_divisions        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.season_division_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_round_entries    ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read season divisions" ON public.season_divisions;
CREATE POLICY "Authenticated users read season divisions"
  ON public.season_divisions FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admins manage season divisions" ON public.season_divisions;
CREATE POLICY "Admins manage season divisions"
  ON public.season_divisions FOR ALL TO authenticated
  USING (is_app_admin()) WITH CHECK (is_app_admin());

DROP POLICY IF EXISTS "Authenticated users read division players" ON public.season_division_players;
CREATE POLICY "Authenticated users read division players"
  ON public.season_division_players FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admins manage division players" ON public.season_division_players;
CREATE POLICY "Admins manage division players"
  ON public.season_division_players FOR ALL TO authenticated
  USING (is_app_admin()) WITH CHECK (is_app_admin());

DROP POLICY IF EXISTS "Authenticated users read round entries" ON public.player_round_entries;
CREATE POLICY "Authenticated users read round entries"
  ON public.player_round_entries FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admins manage round entries" ON public.player_round_entries;
CREATE POLICY "Admins manage round entries"
  ON public.player_round_entries FOR ALL TO authenticated
  USING (is_app_admin()) WITH CHECK (is_app_admin());

REVOKE ALL ON public.season_divisions, public.season_division_players, public.player_round_entries FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.season_divisions, public.season_division_players, public.player_round_entries
  TO authenticated;
GRANT ALL
  ON public.season_divisions, public.season_division_players, public.player_round_entries
  TO service_role;
