import { MatchStatus, NinePlayed } from './enums';

/**
 * Represents a score for a single hole in a match
 * Maps to the 'scores' table in the database
 */
export interface HoleScore {
  /** Unique identifier */
  id?: string;
  /** The hole number (1-18) */
  hole_number: number;
  /** Par for the hole */
  par: number;
  /** Stroke index for the hole */
  handicap: number;
  /** Yardage for the hole */
  yards: number;
  /** Player's gross score for the hole */
  score?: number;
  /** Points earned on the hole */
  points?: number;
  /** Player's net score for the hole */
  net_score?: number;
}

/**
 * Base match interface aligned with 'matches' table in database
 */
export interface Match {
  /** Unique identifier for the match */
  id: string;
  /** Date of the match */
  date: string;
  /** ID of the season this match belongs to */
  season_id: string;
  /** ID of the home team */
  home_team_id: string;
  /** ID of the away team */
  away_team_id: string;
  /** Course name (legacy field, prefer using course_id) */
  course: string;
  /** Current status of the match */
  status: MatchStatus;
  /** Week number in the season */
  week_number: number;
  /** When the match was created */
  created_at?: string;
  /** When the match was last updated */
  updated_at?: string;
  /** Home team's total points */
  home_team_score?: number;
  /** Away team's total points */
  away_team_score?: number;
  /** ID of the course where the match is played */
  course_id: string;
  /** Whether this is a playoff/tournament match */
  is_playoff?: boolean;
  /** Additional notes about the match */
  notes?: string;
}

/**
 * Player match interface aligned with 'player_matches' table in database
 */
export interface PlayerMatch {
  /** Unique identifier */
  id: string;
  /** Foreign key to matches.id */
  match_id: string;
  /** Foreign key to players.id */
  player_id: string;
  /** Foreign key to players.id for opponent */
  opponent_id: string;
  /** Points earned in match */
  points: number;
  /** Gross score for 9 holes */
  gross_score?: number;
  /** Net score for 9 holes */
  net_score?: number;
  /** When the record was created */
  created_at?: string;
  /** When the record was updated */
  updated_at?: string;
  /** Player's handicap for this match */
  player_hcp?: number;
  /** Opponent's handicap for this match */
  opponent_hcp?: number;
  /** Opponent's gross score */
  opponent_gross_score?: number;
  /** Opponent's net score */
  opponent_net_score?: number;
  /** Opponent's points */
  opponent_points?: number;
  /** Foreign key to tees.id */
  tee_id?: string;
  /** Player's position within team */
  position?: number;
  /** Which nine holes played (front/back) */
  nine_played: NinePlayed;
  /** Scheduled tee time */
  tee_time?: string;
}

/**
 * Extended player match information from get_player_matches_for_match RPC
 * Clean structure with explicit player/opponent fields and backward compatibility aliases
 */
export interface PlayerMatchExtended {
  /** Unique identifier */
  id: string;
  /** Match ID */
  match_id: string;
  /** Player ID */
  player_id: string;
  /** Opponent ID */
  opponent_id: string;
  /** Player position (rank) */
  position: number;
  /** Which nine holes are played (front/back) */
  nine_played: NinePlayed;
  /** Match status */
  status: MatchStatus;
  
  /** Player's gross score */
  gross_score?: number;
  /** Player's net score */
  net_score?: number;
  /** Player's points */
  points?: number;
  /** Opponent's gross score */
  opponent_gross_score?: number;
  /** Opponent's net score */
  opponent_net_score?: number;
  /** Opponent's points */
  opponent_points?: number;
  
  /** Player's 9-hole course handicap for this match */
  player_handicap?: number;
  /** Opponent's 9-hole course handicap for this match */
  opponent_handicap?: number;
  
  /** Player's team ID (explicit) */
  player_team_id?: string;
  /** Opponent's team ID (explicit) */
  opponent_team_id?: string;
  /** Backward compatibility alias for player_team_id */
  team_id?: string;
  /** Backward compatibility alias for opponent_team_id */
  opponent_actual_team_id?: string;
  
  /** Tee ID for player */
  tee_id?: string;
  /** Tee name for player */
  tee_name?: string;
  /** Tee ID for opponent */
  opponent_tee_id?: string;
  /** Tee name for opponent */
  opponent_tee_name?: string;
  /** Scheduled tee time */
  tee_time?: string;
  
  /** Match date */
  date: string;
  /** Week number in the season */
  week_number: number;
  /** Season ID */
  season_id?: string;
  /** Course ID */
  course_id: string;
  /** Course name */
  course_name?: string;
  
  /** Player name */
  player_name: string;
  /** Opponent name */
  opponent_name: string;

  /** Player's profile photo URL (for avatar) */
  player_profile_photo_url?: string | null;
  /** Opponent's profile photo URL (for avatar) */
  opponent_profile_photo_url?: string | null;

  /** Player's team name */
  player_team_name?: string;
  /** Opponent's team name */
  opponent_team_name?: string;
  /** Backward compatibility alias for player_team_name */
  team_name?: string;
  
  /** Player absent flag */
  player_absent?: boolean;
  /** Opponent absent flag */
  opponent_absent?: boolean;

  /** Whether the player side has confirmed the scorecard */
  player_confirmed?: boolean;
  /** Whether the opponent side has confirmed the scorecard */
  opponent_confirmed?: boolean;
  /** Auth user ID who confirmed for the player side */
  player_confirmed_by?: string;
  /** Auth user ID who confirmed for the opponent side */
  opponent_confirmed_by?: string;
  /** Timestamp when player side confirmed */
  player_confirmed_at?: string;
  /** Timestamp when opponent side confirmed */
  opponent_confirmed_at?: string;

  /** When the record was created */
  created_at?: string;
  /** When the record was last updated */
  updated_at?: string;
  
  // Legacy fields for backward compatibility
  is_complete?: boolean;
  scorecard_image_url?: string | null;
}

/**
 * Represents a single player pairing within a larger match
 */
export interface PlayerMatchup {
  id: string;
  player_id: string;
  player_name: string;
  opponent_id: string;
  opponent_name: string;
  tee_time: string;
  nine_played: NinePlayed;
}

/**
 * Detailed view of a match with all possible fields.
 */
export interface MatchDetails {
  id: string;
  date: string;
  status: MatchStatus;
  course_name: string;
  season_name?: string;
  home_team_name: string;
  away_team_name: string;
  home_team_score?: number;
  away_team_score?: number;
  home_team_id: string;
  away_team_id: string;
  season_id: string;
  course_id: string;
  week_number?: number;
  player_matches: PlayerMatchup[];
}

/**
 * Represents a player's next match (either InProgress or Upcoming)
 * Maps to the player_upcoming_matches view in the database
 */
export interface PlayerNextMatch {
  /** Player match ID */
  player_match_id: string;
  /** Player ID */
  player_id: string;
  /** Opponent ID (null if not assigned) */
  opponent_id: string | null;
  /** Scheduled tee time */
  tee_time: string | null;
  /** Which nine holes are played (front/back) */
  nine_played: NinePlayed;
  /** Tee ID reference */
  tee_id: string | null;
  /** Player position (rank) */
  position: number | null;
  
  /** Match ID */
  match_id: string;
  /** Match date */
  date: string;
  /** Course ID */
  course_id: string;
  /** Match status (as string) */
  status: MatchStatus;
  /** Week number in the season */
  week_number: number | null;
  /** Course name */
  course_name: string;
  
  /** Player name */
  player_name: string;
  /** Player handicap index (decimal) */
  player_handicap: number;
  /** Opponent name */
  opponent_name: string;
  /** Opponent handicap index (decimal) */
  opponent_handicap: number;
  
  /** Team ID */
  team_id: string | null;
  /** Team name */
  team_name: string | null;
  /** Opponent team ID */
  opponent_team_id: string | null;
  /** Opponent team name */
  opponent_team_name: string | null;
  
  /**
   * Status priority for sorting
   * (lower numbers appear first in lists)
   */
  status_priority: number;
}

// Type guards
export function isCompletedMatch(match: { status: MatchStatus }): boolean {
  return match.status === MatchStatus.Completed;
}

export function isUpcomingMatch(match: { status: MatchStatus }): boolean {
  return match.status === MatchStatus.Upcoming;
}

/**
 * Legacy type aliases for backward compatibility
 * These types maintain compatibility with existing code while we transition to the new schema
 */

// Match status export for backward compatibility
export { MatchStatus } from './enums';

// Legacy type definitions for backward compatibility
export type BaseMatch = Omit<Match, 'home_team_score' | 'away_team_score' | 'course_id'>;
export type TeamMatch = Match; // Match is team vs team not any details about the player to player match that we probably want here
export type MatchWithDetails = MatchDetails; // Alias for MatchDetails
export type TeamMatchDetails = MatchDetails; // Alias for MatchDetails
export type DisplayMatch = Match; // Alias for Match

/**
 * Match leader information with live score calculations
 * Returned by the get_match_leader RPC
 */
export interface MatchLeaderInfo {
  found: boolean;
  match_id: string;
  player_one_id: string;
  player_two_id: string;
  player_one_name: string;
  player_two_name: string;
  player_one_points: number;
  player_two_points: number;
  leader_id: string | null;
  leader_name: string | null;
  points_difference: number;
}

// Match status-specific types (for backward compatibility)
export type UpcomingMatch = Match & {
  status: MatchStatus.Scheduled | MatchStatus.Upcoming;
  // Additional backward compatibility fields
  tee_time?: string | null;
  course_name?: string;
};

export type CompletedMatch = Match & {
  status: MatchStatus.Completed;
  // Additional backward compatibility fields
  player_points?: number;
  player_gross_score?: number;
  player_net_score?: number;
  player_name?: string;
  position?: number;
};

export type InProgressMatch = Match & { status: MatchStatus.InProgress };

// Legacy view type (for backward compatibility)
export type PlayerMatchView = PlayerMatchExtended;
