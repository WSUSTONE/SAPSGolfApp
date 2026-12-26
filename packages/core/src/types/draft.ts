// Draft system types

export interface SeasonPlayer {
  id: string;
  season_id: string;
  player_id: string;
  is_active: boolean;
  player_index: number;
  created_at: string;
  updated_at: string;
}

export interface Draft {
  id: string;
  season_id: string;
  team_count: number;
  status: 'setup' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  current_round: number;
  current_pick_index: number;
  snake_direction: 'forward' | 'reverse';
  draft_date?: string | null;
  /** Defending Champions team: pre-filled, never on the clock. */
  champion_team_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface DraftPick {
  id: string;
  draft_id: string;
  team_id: string | null;
  player_id: string;
  player_name?: string;
  round_number: number;
  pick_number: number;
  position_bucket: number;
  picked_at: string | null;
  picked_by?: string | null;
}

export interface AvailableDraftPlayer {
  player_id: string;
  player_name: string;
  handicap_index: number;
  position_bucket: number;
  player_position?: number;
  discord_handle?: string | null;
}

export interface DraftState {
  draft: Draft;
  /** Team ids in draw order (round 1). */
  draft_order: string[];
  /** Team on the clock and the picks still to come (get_draft_clock). */
  clock: import('../utils/draftOrder').DraftClock | null;
  teams: Array<{
    id: string;
    name: string;
    picks: DraftPick[];
  }>;
  available_players: AvailableDraftPlayer[];
  current_team?: {
    id: string;
    name: string;
  };
}
