/**
 * Represents a player in the SAPS Golf system
 */
export interface Player {
  /** Unique identifier for the player */
  id: string;
  
  /** Player's full name */
  name: string;
  
  /** Player's email address */
  email: string;
  
  /** Player's phone number */
  phone: string | null;
  
  /** Current handicap index */
  index: number;
  
  /** Date of birth in YYYY-MM-DD format */
  date_of_birth: string | null;
  
  /** Number of years active in SAPS */
  years_active: number | null;
  
  /** Whether the player is currently active */
  is_active?: boolean;
  is_admin?: boolean;
  
  /** Timestamp when the record was created */
  created_at: string | null;
  
  /** Timestamp when the record was last updated */
  updated_at: string | null;
}

/**
 * Player information with team details
 */
export interface PlayerWithTeam extends Omit<Player, 'team_id' | 'team_name'> {
  /** Team ID the player belongs to */
  teamId: string;
  
  /** Team name */
  teamName: string;
  
  /** Player's position within the team (1-6) */
  position: number;
}

export interface PlayerStats {
  id: string;
  playerId: string;
  seasonId: string;
  totalPoints: number;
  matchesPlayed: number;
  averageGrossScore: number;
  averageNetScore: number;
  lastTenRounds: RoundSummary[];
  created_at?: string;
  updated_at?: string;
}

export interface RoundSummary {
  id: string;
  date: string;
  grossScore: number;
  netScore: number;
  pointsEarned: number;
  matchId: string;
}

export type PlayerWithStats = Player & PlayerStats;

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

export type NinePlayed = 'front' | 'back';

export interface PlayerMatchInfo {
  id: string; // Likely the player_match record id
  match_id: string; // The actual match id
  player_id: string;
  name: string;
  team_id: string;
  team_name: string;
  handicap: number;
  position?: number; // Should be optional as it might not always be present
  tee_id?: string;
  nine_played?: NinePlayed;
}

// Extended player data for internal use in ScorecardScreen
export interface PlayerScoringData extends PlayerMatchInfo {
  entitledSIsForDifferential: number[]; // Stroke Indexes where player gets a stroke in a differential match on the current 9
  directStrokeCountPerHole: Record<number, number>; // Map of hole number -> stroke count (0,1,2) for full handicap on their tee
}
