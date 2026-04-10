// Common types for player components
export interface PlayerData {
  id: string;
  name: string;
  email: string;
  index: number;
  team_id?: string;
  team_name?: string;
  position?: number;
  year_joined?: number;
  skipped_years?: number[];
  date_of_birth?: string;
}

// Renamed to avoid naming conflicts with the component
export interface PlayerStatsData {
  matches_played: number;
  matches_won: number;
  points_earned: number;
  average_points: number;
  low_gross: number;
  low_net: number;
}

export interface MatchData {
  id: string;
  date: string;
  course: string;
  opponent_name: string;
  points_earned: number;
  result: 'win' | 'loss' | 'tie';
  score: number;
}
