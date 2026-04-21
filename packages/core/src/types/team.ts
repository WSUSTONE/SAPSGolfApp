import { Player } from './player';

/**
 * Represents a team in the SAPS Golf system
 */
export interface Team {
  /** Unique identifier for the team */
  id: string;
  
  /** Name of the team */
  name: string;
  
  /** ID of the season this team belongs to */
  season_id: string;
  
  /** Total points accumulated by the team in the current season */
  total_points?: number;
  
  /** Current rank of the team in the standings */
  rank?: number;
  
  /** URL or path to the team's logo/image */
  logo_url?: string;
  
  /** Optional team description */
  description?: string;
  
  /** Timestamp when the record was created */
  created_at: string;
  
  /** Timestamp when the record was last updated */
  updated_at: string;
}

/**
 * Represents a player's membership in a team
 * Maps to the 'team_players' table in the database
 */
export interface TeamMember {
  /** Unique identifier for the team membership */
  id: string;
  
  /** ID of the team */
  team_id: string;
  
  /** ID of the player */
  player_id: string;
  
  /** Player's position within the team */
  position: number;
  
  /** Timestamp when the record was created */
  created_at?: string;
  
  /** Timestamp when the record was last updated */
  updated_at?: string;
  /** Player details (joined from players table) */
  player?: Player;
  /** Whether the team member is active - backward compatibility field */
  is_active?: boolean;

  /** Date when player joined the team - backward compatibility field */
  joined_date?: string;
}

/**
 * Types of seasons supported by the SAPS Golf system
 */
export type SeasonType = 'team_based' | 'individual' | 'tournament';

/**
 * Represents a season in the SAPS Golf league
 */
export interface Season {
  /** Unique identifier for the season */
  id: string;
  
  /** Name of the season (e.g., '2023 Summer Season') */
  name: string;
  
  /** Type of competition format */
  season_type?: SeasonType;
  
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
   *  NULL means no split — single standing season. */
  split_week_number?: number | null;
}

/**
 * Extended team information with player members
 */
export interface TeamWithPlayers extends Team {
  team_players?: Array<{
    id: string;
    player_id: string;
    position: number;
    player_name: string;
    player_index: number;
  }>;

}
export interface MatchOpponentInfo {
  opponentPlayerId: string;
  opponentPlayerName: string;
  opponentPlayerPosition: number;
  opponentTeamId: string;
  opponentTeamName: string;
}

export interface TeamPlayerStats {
  player_id: string;
  team_id: string;
  player_name: string;
  team_name: string;
  matches_played: number;
  total_points: number;
  average_points: number;
  win_percentage: number;
  rank: number; 
  [key: string]: any;
}