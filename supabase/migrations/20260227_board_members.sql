-- =============================================================================
-- board_members: Tracks league board positions and who holds them.
-- Positions are assigned to players in the league.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.board_members (
  id              uuid        NOT NULL DEFAULT gen_random_uuid(),
  position_title  text        NOT NULL,
  player_id       uuid        NULL,
  display_order   integer     NOT NULL DEFAULT 0,
  is_voting       boolean     NOT NULL DEFAULT true,
  is_active       boolean     NOT NULL DEFAULT true,
  start_date      date        NULL,
  end_date        date        NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT board_members_pkey PRIMARY KEY (id),
  CONSTRAINT board_members_player_id_fkey
    FOREIGN KEY (player_id) REFERENCES public.players(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_board_members_player
  ON public.board_members(player_id);
CREATE INDEX IF NOT EXISTS idx_board_members_active
  ON public.board_members(is_active, display_order);

-- Auto-update updated_at
CREATE TRIGGER trg_board_members_updated_at
  BEFORE UPDATE ON public.board_members
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- RLS
ALTER TABLE public.board_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone authenticated can read board members"
  ON public.board_members FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Admins can manage board members"
  ON public.board_members FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admins a WHERE a.player_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.admins a WHERE a.player_id = auth.uid()
    )
  );

CREATE POLICY "Service role full access to board members"
  ON public.board_members FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Seed with current board positions
INSERT INTO public.board_members (position_title, display_order, is_voting, player_id)
SELECT val.position_title, val.display_order, val.is_voting, p.id
FROM (VALUES
  ('President',                    1, true),
  ('Membership Chairman',          2, true),
  ('Handicap Chairman',            3, true),
  ('Treasurer',                    4, true),
  ('Secretary',                    5, true),
  ('Prize Chairman',               6, true),
  ('Midyear Chairman',             7, true),
  ('Year End Chairman',            8, true),
  ('Hospitality Chairman',         9, true),
  ('HCP Chairman Assistant',      10, false)
) AS val(position_title, display_order, is_voting)
LEFT JOIN public.players p ON FALSE  -- player_id will be NULL; assign via admin UI
;
