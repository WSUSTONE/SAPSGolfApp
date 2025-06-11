export interface Hole {
  id: string;
  number: number;
  par: number;
  yardage: number;
  strokeIndex: number;
  tee?: string;
  tee_id?: string;
  course?: string;
  course_id?: string;
  tee_info?: {
    id: string;
    name: string;
    color: string;
    slope: number;
    rating: number;
  };
}

export interface PlayerMatch {
  player_id: string;
  name: string;
  index: number;
  handicap: number;
  position: number;
  team_id: string;
  team_name: string;
  nine_played?: 'front' | 'back';
  tee_id?: string;
  opponent_id?: string;
  points?: number;
  gross_score?: number;
  net_score?: number;
  opponent_gross_score?: number;
  opponent_net_score?: number;
  opponent_points?: number;
}

export interface Score {
  id?: string;
  match_id: string;
  player_id: string;
  hole_number: number;
  score: number;
  hole_id: string;
  net_score?: number;
  points?: number;
  created_at?: string;
  updated_at?: string;
}

export interface MatchScore {
  player_id: string;
  gross_score: number;
  net_score: number;
  points: number;
}
