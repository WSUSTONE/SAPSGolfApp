import { Course } from './course';
import { Player } from './player';

export type MatchStatus = 'scheduled' | 'in_progress' | 'completed';

export type NinePlayed = 'front' | 'back';

/**
 * Represents a match between two players in the SAPS Golf system
 */
export interface Match {
  /** Unique identifier for the match */
  id: string;
  
  /** Reference to the team match this individual match is part of */
  team_match_id: string;
  
  /** ID of the home team player */
  home_player_id: string;
  
  /** ID of the away team player */
  away_player_id: string;
  
  /** Handicap strokes for the home player on this course/tee */
  home_player_handicap: number;
  
  /** Handicap strokes for the away player on this course/tee */
  away_player_handicap: number;
  
  /** Points earned by the home player */
  home_player_points: number;
  
  /** Points earned by the away player */
  away_player_points: number;
  
  /** Course where the match is being played */
  course: string;
  
  /** Tee being played from */
  tee: string;
  
  /** Date of the match */
  match_date: string;
  
  /** Tee time for the match */
  tee_time: string;
  
  /** Which 9 holes are being played (front or back) */
  nine_played: NinePlayed;
  
  /** Status of the match */
  status: MatchStatus;
  
  /** Optional match notes */
  notes?: string;
  
  /** Timestamp when the record was created */
  created_at: string;
  
  /** Timestamp when the record was last updated */
  updated_at: string;
}

/**
 * Score for a single hole in a match
 */
export interface HoleScore {
  /** Unique identifier for the hole score */
  id: string;
  
  /** Reference to the match this score belongs to */
  match_id: string;
  
  /** Hole number (1-18) */
  hole_number: number;
  
  /** Home player's gross score */
  home_gross_score: number;
  
  /** Away player's gross score */
  away_gross_score: number;
  
  /** Home player's net score */
  home_net_score: number;
  
  /** Away player's net score */
  away_net_score: number;
  
  /** Points earned by home player on this hole */
  home_points: number;
  
  /** Points earned by away player on this hole */
  away_points: number;
  
  /** Whether home player gets a stroke on this hole */
  home_gets_stroke: boolean;
  
  /** Whether away player gets a stroke on this hole */
  away_gets_stroke: boolean;
  
  /** Timestamp when the record was created */
  created_at: string;
  
  /** Timestamp when the record was last updated */
  updated_at: string;
}

/**
 * Details about a team match, which consists of multiple individual matches
 */
export interface TeamMatch {
  /** Unique identifier for the team match */
  id: string;
  
  /** ID of the home team */
  home_team_id: string;
  
  /** ID of the away team */
  away_team_id: string;
  
  /** Date of the match */
  match_date: string;
  
  /** Tee time for the match */
  tee_time: string;
  
  /** Course where the match is being played */
  course: string;
  
  /** Total points earned by the home team */
  home_team_score: number;
  
  /** Total points earned by the away team */
  away_team_score: number;
  
  /** Status of the match */
  status: MatchStatus;
  
  /** ID of the season this match belongs to */
  season_id: string;
  
  /** Timestamp when the record was created */
  created_at: string;
  
  /** Timestamp when the record was last updated */
  updated_at: string;
}

/**
 * Extended match details with related data
 */
export interface MatchWithDetails extends Omit<Match, 'course'> {
  /** Course details */
  course: Course;
  
  /** Team match this individual match is part of */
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
  };
  
  /** Away team details */
  away_team: {
    id: string;
    name: string;
    logo_url?: string;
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
  
  /** Status summary */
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
