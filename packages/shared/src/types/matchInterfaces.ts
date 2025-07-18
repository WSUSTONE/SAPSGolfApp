import { MatchStatus, NinePlayed } from './enums';

/**
 * Represents a score for a single hole in a match
 */
export interface HoleScore {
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
 * Base interface for all match types with common fields
 */
export interface BaseMatch {
  /** Unique identifier for the match */
  id: string;
  /** Match identifier (may be same as id) */
  match_id: string;
  /** Date of the match in ISO format */
  date: string;
  /** ID of the season this match belongs to */
  season_id: string;
  /** ID of the course where the match is played */
  course_id: string;
  /** Name of the course */
  course_name: string;
  /** Week number in the season */
  week_number: number;
  /** Current status of the match */
  status: MatchStatus;
  /** Scheduled tee time */
  tee_time: string;
  /** ID of the tee where the match is played */
  tee_id: string;
  /** When the match was created */
  created_at?: string;
  /** When the match was last updated */
  updated_at?: string;
  
  // Player-specific fields (can be undefined for team views)
  player_id?: string;
  opponent_id?: string;
  player_name?: string;
  opponent_name?: string;
  player_hcp?: number;
  opponent_hcp?: number;
  player_index?: number;
  opponent_index?: number;
  position?: number;
  nine_played: NinePlayed;
  
  // Team fields for player matches
  home_team_id?: string;
  away_team_id?: string;
}

/**
 * Extended with team information for team matches
 */
export interface TeamMatch extends BaseMatch {
  /** ID of the home team */
  home_team_id: string;
  /** ID of the away team */
  away_team_id: string;
  /** Name of the home team */
  home_team_name: string;
  /** Name of the away team */
  away_team_name: string;
}

/**
 * Extended with scoring information for completed matches
 */
export interface ScoredMatch extends TeamMatch {
  /** Player's team ID */
  team_id: string;
  /** Player's team name */
  team_name: string;
  /** Opponent's team ID */
  opponent_team_id: string;
  /** Opponent's team name */
  opponent_team_name: string;
  /** Player's points in the match */
  player_points: number;
  /** Opponent's points in the match */
  opponent_points: number;
  /** Player's gross score */
  player_gross_score: number;
  /** Player's net score */
  player_net_score: number;
  /** Opponent's gross score */
  opponent_gross_score: number;
  /** Opponent's net score */
  opponent_net_score: number;
}

/**
 * Player-specific view of a match with team context
 */
export interface PlayerMatchView {
  /** Match ID */
  id: string;
  /** Match ID (duplicate of id for compatibility) */
  match_id: string;
  /** Player ID */
  player_id: string;
  /** Player name */
  player_name: string;
  /** Player's name (alias for player_name) */
  name: string;
  /** Player's handicap (alias for player_index) */
  handicap: number;
  /** Player's handicap index */
  player_index: number;
  /** Team ID */
  team_id: string;
  /** Team name */
  team_name: string;
  /** Opponent ID */
  opponent_id: string;
  /** Opponent name */
  opponent_name: string;
  /** Opponent team ID */
  opponent_team_id: string;
  /** Opponent team name */
  opponent_team_name: string;
  /** Match date */
  date: string;
  /** Tee time */
  tee_time: string;
  /** Tee ID */
  tee_id: string;
  /** Course ID */
  course_id: string;
  /** Course name */
  course_name: string;
  /** Season ID */
  season_id: string;
  /** Week number */
  week_number: number;
  /** Match status */
  status: MatchStatus;
  /** Player points */
  points: number;
  /** Player points (alias for points) */
  player_points: number;
  /** Opponent points */
  opponent_points: number;
  /** Player gross score */
  gross_score: number;
  /** Player gross score (alias for gross_score) */
  player_gross_score: number;
  /** Player net score */
  net_score: number;
  /** Player net score (alias for net_score) */
  player_net_score: number;
  /** Opponent gross score */
  opponent_gross_score: number;
  /** Opponent net score */
  opponent_net_score: number;
  /** Player position */
  position: number;
  /** Player handicap from database view */
  player_handicap: number;
  /** Opponent handicap from database view */
  opponent_handicap: number;
  /** opponent handicap */
  opponent_hcp: number;
  /** Opponent handicap index */
  opponent_index: number;
  /** Which nine is being played */
  nine_played: NinePlayed;
  /** Created at timestamp */
  created_at: string;
  /** Updated at timestamp */
  updated_at: string;
  // Team match fields
  team_score?: number;
  opponent_team_score?: number;
}

/**
 * A match that has not yet started.
 */
export interface UpcomingMatch extends ScoredMatch {
  status: MatchStatus.Upcoming;
}

/**
 * A match that is in progress
 */
export interface InProgressMatch extends ScoredMatch {
  status: MatchStatus.InProgress;
  /** Detailed scores for each hole */
  hole_scores?: HoleScore[];
}
/**
 * A match that has been completed
 */
export interface CompletedMatch extends ScoredMatch {
  status: MatchStatus.Completed;
  /** Detailed scores for each hole */
  hole_scores?: HoleScore[];
}

/**
 * Represents a single player pairing within a larger match
 */
export interface PlayerMatchup {
  id: string; // This is the player_matches.id
  player_id: string;
  player_name: string;
  opponent_id: string;
  opponent_name: string;
  tee_time: string;
  nine_played: NinePlayed;
}

/**
 * Detailed view of a match with all possible fields.
 * Primarily for completed matches but maintains flexibility.
 */
export interface MatchDetails {
  id: string; // This is the matches.id
  date: string;
  status: MatchStatus;
  course_name: string;
  season_name: string;
  home_team_name: string;
  away_team_name: string;
  home_team_score: number;
  away_team_score: number;
  home_team_id: string;
  away_team_id: string;
  season_id: string;
  course_id: string;
  player_matches: PlayerMatchup[];
}

/**
 * Union type representing any match state
 */
export type Match = UpcomingMatch | CompletedMatch | InProgressMatch;

/**
 * Type guard to check if a match is completed
 * @param match The match to check
 * @returns True if the match is completed
 */
export function isCompletedMatch(match: Match): match is CompletedMatch {
  return (match as any).status === MatchStatus.Completed;
}

/**
 * Type guard to check if a match is upcoming
 * @param match The match to check
 * @returns True if the match is scheduled or in progress
 */
export function isUpcomingMatch(match: Match): match is UpcomingMatch {
  const status = (match as any).status;
  return status === MatchStatus.Scheduled || status === MatchStatus.InProgress;
}

/**
 * Type guard to check if a match has team information
 * @param match The match to check
 * @returns True if the match has team information
 */
export function isTeamMatch(match: Match | TeamMatch): match is TeamMatch {
  return 'home_team_id' in match && 'away_team_id' in match;
}

/**
 * Type guard to check if a match has scoring information
 * @param match The match to check
 * @returns True if the match has scoring information and is in progress or completed
 */
export function isScoredMatch(match: Match | ScoredMatch): match is ScoredMatch {
  const hasScoringFields = (
    'player_points' in match && 
    'opponent_points' in match &&
    'player_gross_score' in match &&
    'player_net_score' in match &&
    'opponent_gross_score' in match &&
    'opponent_net_score' in match
  );
  
  return hasScoringFields && 
         (match.status === MatchStatus.Completed || 
          match.status === MatchStatus.InProgress);
}
/**
 * Extended player match information from the player_matches_extended view
 */
export interface PlayerMatchExtended {
  /** Match ID */
  id: string;
  /** Match ID (duplicate of id for compatibility) */
  match_id: string;
  /** Player ID */
  player_id: string;
  /** Player name */
  player_name: string;
  /** Team ID */
  team_id: string;
  /** Team name */
  team_name: string;
  /** Opponent ID */
  opponent_id: string;
  /** Opponent name */
  opponent_name: string;
  /** Opponent team ID */
  opponent_team_id: string;
  /** Opponent team name */
  opponent_team_name: string;
  /** Match date */
  date: string;
  /** Tee time */
  tee_time: string;
  /** Tee ID */
  tee_id: string;
  /** Course ID */
  course_id: string;
  /** Course name */
  course_name: string;
  /** Season ID */
  season_id: string;
  /** Week number */
  week_number: number;
  /** Match status */
  status: MatchStatus;
  /** Player points */
  points: number;
  /** Opponent points */
  opponent_points: number;
  /** Player gross score */
  gross_score: number;
  /** Player net score */
  net_score: number;
  /** Opponent gross score */
  opponent_gross_score: number;
  /** Opponent net score */
  opponent_net_score: number;
  /** Player position */
  position: number;
  /** Player handicap index */
  player_index: number;
  /** Opponent handicap index */
  opponent_index: number;
  /** Player handicap */
  player_handicap: number;
  /** Opponent handicap */
  opponent_handicap: number; 
  /** Which nine is being played */
  nine_played: NinePlayed;
  /** Created at timestamp */
  created_at: string;
  /** Updated at timestamp */
  updated_at: string;
}

// Legacy type aliases for backward compatibility
export { MatchStatus } from './enums';

/**
 * Represents a player's next match (either InProgress or Upcoming)
 * Used by the player_next_match_view in the database
 */
export interface PlayerNextMatch {
  player_match_id: string;
  player_id: string;
  opponent_id: string | null;
  tee_time: string | null;
  nine_played: string | null;
  tee_id: string | null;
  position: number | null;
  match_id: string;
  date: string;
  course_id: string;
  status: string;
  week_number: number | null;
  course_name: string;
  player_name: string;
  player_handicap: number | null;
  opponent_name: string | null;
  opponent_handicap: number | null;
  team_id: string | null;
  team_name: string | null;
  opponent_team_id: string | null;
  opponent_team_name: string | null;
  status_priority: number;
}

/**
 * @deprecated Use TeamMatch instead
 */
export type TeamMatchDetails = TeamMatch;

/**
 * @deprecated Use PlayerMatchView instead
 */
export type PlayerMatch = PlayerMatchView;

/**
 * @deprecated Use MatchDetails instead
 */
export type MatchWithDetails = MatchDetails;

/**
 * @deprecated Use BaseMatch instead
 */
export type DisplayMatch = BaseMatch;
