export interface PlayerSideGames {
  player_id: string;
  season_id: string;
  in_pot_game: boolean;
  in_kp_game: boolean;
  has_paid: boolean;
  amount_paid: number;
  created_at: string;
  updated_at: string;
}

export interface PlayerPotGameEntry {
  player_id: string;
  player_name: string;
  team_id: string | null;
  team_name: string | null;
  team_position: number | null;
  season_id: string | null;
  in_pot_game: boolean;
  in_kp_game: boolean;
  has_paid: boolean;
  amount_paid: number;
  updated_at: string | null;
}

export interface PlayerPotGameWeekEntry {
  match_id: string;
  player_id: string;
  player_name: string;
  opponent_id: string | null;
  opponent_name: string | null;
  team_name: string | null;
  team_position: number | null;
  week_number: number;
  week_label: string;
  match_date: string;
  course_name: string | null;
  gross_score: number | null;
  net_score: number | null;
  kp_awarded: boolean;
}
