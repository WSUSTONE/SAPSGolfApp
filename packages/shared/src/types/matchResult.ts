export interface MatchResult {
  id?: string;
  match_id: string;
  player_id: string;
  gross_score: number;
  net_score: number;
  points: number;
  nine_played: 'front' | 'back';
  created_at?: string;
  updated_at?: string;
}
