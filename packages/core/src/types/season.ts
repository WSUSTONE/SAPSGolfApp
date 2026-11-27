/**
 * Types of seasons supported by the SAPS Golf system
 */
export type SeasonType = 'team_based' | 'individual' | 'tournament';

/**
 * Enhanced Season interface with season type support
 */
export interface Season {
  /** Unique identifier for the season */
  id: string;
  
  /** Name of the season (e.g., '2023 Summer Season') */
  name: string;
  
  /** Type of competition format */
  season_type: SeasonType;
  
  /** Start date of the season (YYYY-MM-DD) */
  start_date: string;
  
  /** End date of the season (YYYY-MM-DD) */
  end_date: string;
  
  /** Whether this is the currently active season */
  is_active: boolean;
  
  /** Optional description of the season */
  description?: string;
  
  /** Timestamp when the record was created */
  created_at: string | null;

  /** Timestamp when the record was last updated */
  updated_at: string | null;

  /** Entry fee for the pot game per player for this season */
  pot_game_fee?: number;

  /** Entry fee for the KP (Closest to Pin) game per player for this season */
  kp_game_fee?: number;

  /** Number of low gross place winners excluded from the net competition payout */
  pot_game_gross_exclude?: number;

  /** Week number after which team scores reset for the second half.
   *  When set, team standings are tracked per half. Individual player
   *  points always accumulate across the full season.
   *  NULL means no split — single standing season. */
  split_week_number?: number | null;

  /** Scoring format: 'classic' match play or the 2027 'nine_and_nine' format. */
  scoring_version?: 'classic' | 'nine_and_nine';

  /** Timestamp when the season was finalized by an admin (null = not yet finalized). */
  finalized_at?: string | null;
}

/**
 * Season configuration for different types
 */
export interface SeasonConfig {
  /** Maximum team size (6 for team_based, 1 for individual) */
  max_team_size: number;
  
  /** Whether teams are required (false for individual) */
  requires_teams: boolean;
  
  /** Scoring method */
  scoring_method: 'team_points' | 'individual_points' | 'stroke_play';
  
  /** Match format */
  match_format: 'team_vs_team' | 'head_to_head' | 'tournament';
}
