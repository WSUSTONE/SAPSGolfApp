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
