import { PostgrestError } from '@supabase/supabase-js';
import { Player, Team } from '../../types';

export interface TestDataOperationResult<T = any> {
  data: T | null;
  error: PostgrestError | Error | null;
  success: boolean;
  message: string;
}

export interface PlayerSelectResult {
  id: string;
  name: string;
  index: number;
}


// Local interface for matches table inserts, based on db-schema.md
export interface MatchInsert {
  id?: string; // UUID, default in DB
  season_id: string;
  home_team_id: string;
  away_team_id: string;
  course: string; // Course name (text, not ID)
  course_id: string;
  date: string; // ISO date string (YYYY-MM-DD)
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  week_number: number;
  home_team_score?: number;
  away_team_score?: number;
  front_back_ind?: 'front' | 'back' | null; // 'front' or 'back'
  tee_time?: string | null; // Format: 'HH:MM:SS'
}
// Local interface for player_matches table inserts, based on db-schema.md
interface PlayerMatchInsert {
  id?: string; // UUID, default in DB
  match_id: string;
  player_id: string;
  opponent_id?: string | null;
  team_id: string;
  opponent_team_id?: string | null;
  player_score?: number | null;
  opponent_score?: number | null;
  player_gross_score?: number | null;
  player_net_score?: number | null;
  opponent_gross_score?: number | null;
  opponent_net_score?: number | null;
  holes_played?: number | null; // Default 9
  status?: string | null; // Default 'pending'
  notes?: string | null;
  position?: number | null;
}
export interface SimPlayer {
  team_id: string;
  position: number;
}

export interface TeamWithPlayers extends Team {
  players: Player[];
}

export interface PlayerWithTeam extends Player {
  team_id?: string;
  position?: number;
}

export interface MatchGenerationOptions {
  seasonId: string;
  weekNumber: number;
  courseId: string;
  matchDate: string;
  teeTime?: string;
}

export interface PlayerMatchGenerationResult {
  matchesProcessed: number;
  matchesWithErrors: number;
  errors?: string[];
}
