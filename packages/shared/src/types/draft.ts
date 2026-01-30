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
  team_count: 8 | 12 | 16;
  status: 'setup' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  current_round: number;
  current_pick_index: number;
  snake_direction: 'forward' | 'reverse';
  draft_date?: string | null;
  created_at: string;
  updated_at: string;
}

export interface DraftPick {
  id: string;
  draft_id: string;
  team_id: string;
  player_id: string;
  round_number: number;
  pick_number: number;
  position_bucket: number;
  picked_at: string;
  picked_by?: string;
}

export interface AvailableDraftPlayer {
  player_id: string;
  player_name: string;
  player_index: number;
  position_bucket: number;
  player_position?: number; // New column name from updated database function
}

export interface DraftState {
  draft: Draft;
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
