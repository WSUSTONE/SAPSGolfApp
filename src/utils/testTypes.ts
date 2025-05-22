// Type definitions for test data generation

export interface Player {
  id: string;
  name: string;
  email: string;
  phone: string;
  index: number;
  date_of_birth?: string;
  years_active?: number;
  created_at?: string;
  updated_at?: string;
}

export interface Team {
  id: string;
  name: string;
  season_id: string;
  created_at?: string;
  updated_at?: string;
}

export interface Season {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface TeamPlayer {
  id: string;
  team_id: string;
  player_id: string;
  rank: number;
  created_at?: string;
  updated_at?: string;
}

export interface Tee {
  id: string;
  name: string;
  color: string;
  slope: number;
  rating: number;
  created_at?: string;
  updated_at?: string;
}

export interface CourseData {
  id: string;
  course: string;
  tee_id: string;
  hole_number: number;
  par: number;
  yardage: number;
  stroke_index: number;
  created_at?: string;
  updated_at?: string;
}

export interface Match {
  id: string;
  date: string;
  season_id: string;
  home_team_id: string;
  away_team_id: string;
  course: string;
  tee_time: string;
  status: 'scheduled' | 'in_progress' | 'completed';
  week_number: number;
  created_at?: string;
  updated_at?: string;
}

export interface PlayerMatch {
  id: string;
  match_id: string;
  player_id: string;
  opponent_id: string;
  points: number;
  gross_score: number;
  net_score: number;
  opponent_gross_score?: number;
  opponent_net_score?: number;
  opponent_points?: number;
  nine_played: 'front' | 'back';
  tee_id?: string;
  created_at?: string;
  updated_at?: string;
}

export interface OperationResult {
  success: boolean;
  message: string;
  error?: any;
  [key: string]: any; // Allow for additional properties
}
