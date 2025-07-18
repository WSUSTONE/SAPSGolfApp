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

export interface Score {
  id?: string;
  match_id: string;
  player_id: string;
  opponent_id: string;
  hole_number: number;
  gross_score: number;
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

/**
 * Score for a single hole in a match (maps to scores table)
 */
export interface HoleScore {
  /** Unique identifier for the hole score */
  id: string;
  
  /** Reference to the match */
  match_id: string;
  
  /** ID of the player */
  player_id: string;
  
  /** ID of the opponent */
  opponent_id: string;
  
  /** Hole number (1-9) */
  hole_number: number;
  
  /** Player's gross score for the hole */
  gross_score: number;
  
  /** Timestamp when the record was created */
  created_at?: string;
  
  /** Timestamp when the record was last updated */
  updated_at?: string;
  
  /** Player gets a stroke on this hole based on handicap (calculated) */
  home_gets_stroke?: boolean;
  
  /** Opponent gets a stroke on this hole based on handicap (calculated) */
  away_gets_stroke?: boolean;
  
  /** Player's net score after applying handicap (calculated) */
  home_net_score?: number;
  
  /** Opponent's net score after applying handicap (calculated) */
  away_net_score?: number;
  
  /** Points earned by player for this hole (calculated) */
  home_points?: number;
  
  /** Points earned by opponent for this hole (calculated) */
  away_points?: number;
}
