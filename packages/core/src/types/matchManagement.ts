/**
 * Types for match management and two-step match creation process
 */

export interface BasicMatchData {
  season_id: string;
  home_team_id: string;
  away_team_id: string;
  course_id?: string;
  match_date?: string;
  status: string;
  week_number?: number;
  notes?: string;
}

export interface PlayerMatchData {
  match_id: string;
  player_id: string;
  opponent_id: string;
  tee_time?: string;
  nine_played?: 'front' | 'back';
  tee_id?: string;
  player_handicap?: number;
  opponent_handicap?: number;
  position?: number;
}

export interface PlayerMatchExtendedData {
  id: string;
  match_id: string;
  player_id: string;
  player_name: string;
  opponent_id: string;
  opponent_name: string;
  tee_time?: string;
  nine_played?: 'front' | 'back';
  tee_id?: string;
  tee_name?: string;
  player_handicap?: number;
  opponent_handicap?: number;
  position?: number;
  status: string;
  date: string;
  course_name?: string;
}

export interface MatchCreationStep {
  step: 'basic' | 'player_assignments';
  completed: boolean;
  data?: any;
}

export interface MatchCreationState {
  currentStep: 'basic' | 'player_assignments';
  basicMatch?: any;
  playerMatches: PlayerMatchExtendedData[];
  seasonType?: 'team_based' | 'individual' | 'tournament';
}

export interface MatchManagementResult {
  success: boolean;
  data?: any;
  error?: string;
}

export interface TeeOption {
  id: string;
  name: string;
  color?: string;
  slope?: number;
  rating?: number;
}

export interface CourseOption {
  id: string;
  name: string;
  tees: TeeOption[];
}

export interface PlayerOption {
  id: string;
  name: string;
  index?: number;
  team_name?: string;
}
