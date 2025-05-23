export interface Hole {
  number: number;
  par: number;
  yardage: number;
  strokeIndex: number; // Also known as handicap
  tee?: string;
  tee_id?: string; // Reference to the tee this hole data is for
  course?: string; // Course name
  course_id?: string; // Reference to the course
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
  rank: number;
  team_id: string;
  team_name: string;
  nine_played?: 'front' | 'back'; // Which 9 holes the player is playing
  tee_id?: string; // Reference to the tee this player is using
  opponent_id?: string;
  points?: number;
  gross_score?: number;
  net_score?: number;
  opponent_gross_score?: number; // Opponent's gross score
  opponent_net_score?: number; // Opponent's net score
  opponent_points?: number; // Opponent's points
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
