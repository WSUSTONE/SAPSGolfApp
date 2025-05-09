export interface Hole {
  number: number;
  par: number;
  yardage: number;
  strokeIndex: number; // Also known as handicap
  tee?: string;
}

export interface PlayerMatch {
  player_id: string;
  name: string;
  index: number;
  handicap: number;
  rank: number;
  team_id: string;
  team_name: string;
}

export interface Score {
  id?: string;
  match_id: string;
  player_id: string;
  hole_number: number;
  gross_score: number;
  net_score?: number;
  points?: number;
  created_at?: string;
  updated_at?: string;
}

export interface MatchScore {
  player_id: string;
  gross_total: number;
  net_total: number;
  points_total: number;
}
