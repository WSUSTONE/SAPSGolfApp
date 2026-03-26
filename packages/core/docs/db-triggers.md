# Database Triggers

This document contains all database triggers in the SAPS Golf App database.

## Player Statistics Triggers

### `trigger_update_player_statistics`

**Table:** player_matches  
**Events:** AFTER INSERT OR UPDATE  
**For Each:** ROW  
**Function:** update_player_statistics_from_match()

**Description:**
Automatically updates player statistics when player matches are completed with scores.

**Trigger Logic:**
1. Fires when player_matches table is modified (INSERT or UPDATE)
2. Only processes records where gross_score and net_score are not null
3. Calculates aggregated statistics from all completed matches for the player
4. Updates or inserts record in player_statistics_base table
5. Recalculates position rankings for all players

**SQL Definition:**
```sql
CREATE TRIGGER trigger_update_player_statistics
    AFTER INSERT OR UPDATE ON player_matches
    FOR EACH ROW
    EXECUTE FUNCTION update_player_statistics_from_match();
```

**Impact:**
- Ensures leaderboard data is always current when matches are completed
- Eliminates need for manual statistics updates
- Maintains data consistency across player_matches and player_statistics_base tables

## Team and Roster Triggers

### `trg_enforce_player_unique_per_season` (Constraint Trigger)

**Table:** team_players  
**Events:** AFTER INSERT OR UPDATE OF team_id, player_id  
**For Each:** ROW  
**Type:** CONSTRAINT TRIGGER (DEFERRABLE INITIALLY IMMEDIATE)  
**Function:** public.trg_enforce_player_unique_per_season()

**Description:**
Prevents a player from being assigned to more than one team within the same season. When a row is inserted into or updated in `team_players`, the trigger checks the season of the target team and ensures the player does not already belong to a different team in that season.

**Trigger Logic:**
1. Look up the `season_id` for `NEW.team_id` from `teams`.
2. If another `team_players` row exists for `NEW.player_id` in the same `season_id` but a different `team_id`, raise a unique_violation (SQLSTATE 23505).
3. Otherwise, allow the change.

**SQL Definition:**
```sql
CREATE OR REPLACE FUNCTION public.trg_enforce_player_unique_per_season()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season_id uuid;
BEGIN
  SELECT season_id INTO v_season_id FROM public.teams WHERE id = NEW.team_id;
  IF v_season_id IS NULL THEN
    RAISE EXCEPTION 'Cannot determine season for team %', NEW.team_id;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.team_players tp
    JOIN public.teams t ON t.id = tp.team_id
    WHERE tp.player_id = NEW.player_id
      AND t.season_id = v_season_id
      AND tp.team_id <> NEW.team_id
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23505',
      MESSAGE = format('Player %s is already assigned to another team in season %s', NEW.player_id, v_season_id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_player_unique_per_season ON public.team_players;
CREATE CONSTRAINT TRIGGER trg_enforce_player_unique_per_season
AFTER INSERT OR UPDATE OF team_id, player_id ON public.team_players
DEFERRABLE INITIALLY IMMEDIATE
FOR EACH ROW
EXECUTE PROCEDURE public.trg_enforce_player_unique_per_season();
```

**Impact:**
- Guarantees season-wide uniqueness of player-to-team membership.
- Surfaces a clear constraint violation (23505) that client code can catch and report.
- Works in tandem with `public.save_team(...)` which inserts/updates `team_players`. See `packages/shared/docs/db-functions.md` for details.

## Handicap Index Triggers

### `trigger_update_player_index_on_gross`

**Table:** player_matches  
**Events:** AFTER UPDATE  
**For Each:** ROW  
**Function:** trg_update_index_on_gross_set()  
**Added:** 2026-02-25

**Description:**
Automatically calls `update_player_index_from_gross` for both the player and opponent when a match is completed (i.e., when `gross_score` transitions from NULL to NOT NULL on a `player_matches` row).

**Trigger Logic:**
1. Fires on every UPDATE of `player_matches`
2. Checks if `OLD.gross_score IS NULL AND NEW.gross_score IS NOT NULL` — only acts on the first time a gross score is written
3. Calls `update_player_index_from_gross(NEW.player_id)` to update the primary player's index
4. Calls `update_player_index_from_gross(NEW.opponent_id)` to update the opponent's index
5. The gate/blend/cap policy inside `update_player_index_from_gross` ensures the index only changes when enough valid rounds exist

**SQL Definition:**
```sql
CREATE OR REPLACE FUNCTION public.trg_update_index_on_gross_set()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF OLD.gross_score IS NULL AND NEW.gross_score IS NOT NULL THEN
    PERFORM public.update_player_index_from_gross(NEW.player_id);
    IF NEW.opponent_id IS NOT NULL THEN
      PERFORM public.update_player_index_from_gross(NEW.opponent_id);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trigger_update_player_index_on_gross
  AFTER UPDATE ON public.player_matches
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_update_index_on_gross_set();
```

**Impact:**
- Indexes are now updated automatically as match scores are confirmed — no admin manual trigger required
- Both players in a matchup get their index refreshed from a single event
- Calls `update_player_index_combined` (not `update_player_index_from_gross`) so tournament score weighting is included

### `trigger_update_index_on_tournament_score`

**Table:** tournament_scores  
**Events:** AFTER INSERT OR UPDATE  
**For Each:** ROW  
**Function:** trg_update_index_on_tournament_score()  
**Added:** 2026-02-26

**Description:**
Automatically calls `update_player_index_combined` for a player when a tournament gross score is inserted or changed. This ensures that as tournament results come in, player indexes are immediately recalculated with the blended match+tournament weighting.

**Trigger Logic:**
1. Resolves `player_id` from `tournament_players` using `NEW.tournament_player_id`
2. Fires on INSERT when `gross_score IS NOT NULL`
3. Fires on UPDATE when `gross_score` changes to a non-null value
4. Calls `update_player_index_combined(player_id)` — uses active season weights (default 66% match / 34% tournament)

**SQL Definition:**
```sql
CREATE OR REPLACE FUNCTION public.trg_update_index_on_tournament_score()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_player_id uuid;
BEGIN
  SELECT tp.player_id INTO v_player_id
    FROM public.tournament_players tp
   WHERE tp.id = NEW.tournament_player_id;

  IF v_player_id IS NULL THEN RETURN NEW; END IF;

  IF (TG_OP = 'INSERT' AND NEW.gross_score IS NOT NULL)
  OR (TG_OP = 'UPDATE' AND OLD.gross_score IS DISTINCT FROM NEW.gross_score AND NEW.gross_score IS NOT NULL)
  THEN
    PERFORM public.update_player_index_combined(v_player_id);
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trigger_update_index_on_tournament_score
  AFTER INSERT OR UPDATE ON public.tournament_scores
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_update_index_on_tournament_score();
```

**Impact:**
- Tournament scores affect a player's index as soon as they are entered, not just after manual admin recalc
- Works in tandem with `trigger_update_player_index_on_gross` so both score sources keep `players.index` current
- If the active season has no tournament weight configured (NULL), the function defaults to 66/34

## Future Triggers

Additional triggers may be added for:
- Team score updates when player matches are completed
- Match status changes when all player matches in a team match are completed
- Tournament standings updates
- Audit logging for admin actions

## Trigger Management

### Disabling Triggers (for bulk operations)
```sql
-- Disable trigger temporarily for bulk operations
ALTER TABLE player_matches DISABLE TRIGGER trigger_update_player_statistics;

-- Re-enable trigger after bulk operation
ALTER TABLE player_matches ENABLE TRIGGER trigger_update_player_statistics;

-- Use admin_backfill_player_statistics() to rebuild statistics after bulk operations
```

### Monitoring Trigger Performance
- Triggers are designed to be efficient and only process necessary data
- Statistics calculations are optimized with proper indexing
- Position recalculation uses efficient ranking queries

## Best Practices

1. **Bulk Operations**: Disable triggers during large data imports and use backfill functions afterward
2. **Testing**: Always test trigger behavior in development before production changes
3. **Monitoring**: Monitor trigger execution time during high-volume periods
4. **Rollback**: Keep backfill functions available to rebuild data if trigger issues occur
