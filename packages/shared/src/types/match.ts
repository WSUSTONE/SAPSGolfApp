import { Course } from './course';
import { Player } from './player';
import { Team } from './team';

export enum MatchStatus {
    Scheduled = 'scheduled',
    InProgress = 'in_progress',
    Completed = 'completed'
}

export type NinePlayed = 'front' | 'back';

/**
 * Represents a player match in the SAPS Golf system (maps to player_matches table)
 */
export interface PlayerMatch {
  /** Unique identifier for the player match */
  id: string;
  
  /** Reference to the team match this individual match is part of */
  match_id: string;
  
  /** ID of the player */
  player_id: string;
  
  /** ID of the opponent player */
  opponent_id: string;
  
  /** Points earned in the match */
  points: number;
  
  /** Gross score for 9 holes */
  gross_score?: number;
  
  /** Net score for 9 holes */
  net_score?: number;
  
  /** Which 9 holes are being played (front or back) */
  nine_played: NinePlayed;
  
  /** Opponent's gross score */
  opponent_gross_score?: number;
  
  /** Opponent's net score */
  opponent_net_score?: number;
  
  /** Opponent's points */
  opponent_points?: number;
  
  /** Tee time */
  tee_time?: string;
  
  /** Tee ID reference */
  tee_id?: string;
  
  /** Player's position within team */
  position?: number;
  
  /** Timestamp when the record was created */
  created_at?: string;
  
  /** Timestamp when the record was last updated */
  updated_at?: string;
}

/**
 * Represents a match between teams in the SAPS Golf system (maps to matches table)
 */
export interface TeamMatch {
  /** Unique identifier for the team match */
  id: string;
  
  /** Match date */
  date: string;
  
  /** Season ID reference */
  season_id: string;
  
  /** Home team ID reference */
  home_team_id: string;
  
  /** Away team ID reference */
  away_team_id: string;
  
  /** Course name */
  course: string;
  
  /** Course ID reference */
  course_id: string;
  
  /** Match status */
  status: MatchStatus | string;
  
  /** Week number in season */
  week_number: number;

  /** Tee time for the match (optional, as it's moving to player_matches) */
  tee_time?: string;
  
  /** Home team total score */
  home_team_score?: number | null;
  
  /** Away team total score */
  away_team_score?: number | null;
  
  /** Front/back nine indicator */
  front_back_ind?: string;
  
  /** Timestamp when the record was created */
  created_at?: string | null | undefined;
  
  /** Timestamp when the record was last updated */
  updated_at?: string | null | undefined;
  
  /** Home team details (joined from teams table) */
  home_team?: Team;
  
  /** Away team details (joined from teams table) */
  away_team?: Team;
  
  /** Course details (joined) */
  course_details?: Course;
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

/**
 * Extended match details with related data (maps to match_details_view)
 */
export interface MatchWithDetails {
  /** Course information */
  course: Course;
  
  /** Team match information */
  team_match: TeamMatch;
  
  /** Scores for each hole in the match */
  hole_scores: HoleScore[];
  
  /** Home player details */
  home_player: Player;
  
  /** Away player details */
  away_player: Player;
}

/**
 * Extended team match details with related data
 */
export interface TeamMatchDetails extends TeamMatch {
  /** Home team details */
  home_team: {
    id: string;
    name: string;
    logo_url?: string;
    season_id: string;
  };
  
  /** Away team details */
  away_team: {
    id: string;
    name: string;
    logo_url?: string;
    season_id: string;
  };
  
  /** Individual matches in this team match */
  matches: Array<{
    id: string;
    home_player_id: string;
    away_player_id: string;
    home_player_name: string;
    away_player_name: string;
    home_player_handicap: number;
    away_player_handicap: number;
    home_player_points: number;
    away_player_points: number;
    status: MatchStatus;
    course: string;
    tee: string;
    match_date: string;
    tee_time: string;
    nine_played: NinePlayed;
  }>;
  
  /** Match status summary */
  status_summary: {
    matches_played: number;
    matches_remaining: number;
    home_wins: number;
    away_wins: number;
    ties: number;
    home_points: number;
    away_points: number;
  };
}

/**
 * Player match with extended information (maps to player_matches_extended view)
 */
export interface PlayerMatchExtended extends PlayerMatch {
  /** Player name */
  player_name: string;
  
  /** Opponent name */
  opponent_name: string;
  
  /** Team name */
  team_name: string;
  
  /** Opposition team name */
  opponent_team_name: string;
  
  /** Match date */
  match_date: string;
  
  /** Course name */
  course_name: string;
}
