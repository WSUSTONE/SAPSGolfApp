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
  phone: string;
  
  /** Current handicap index */
  index: number;
  
  /** Date of birth in YYYY-MM-DD format */
  date_of_birth: string;
  
  /** Number of years active in SAPS */
  years_active: number;
  
  /** Whether the player is currently active */
  is_active: boolean;
  
  /** Timestamp when the record was created */
  created_at: string;
  
  /** Timestamp when the record was last updated */
  updated_at: string;
}

/**
 * Player information with team details
 */
export interface PlayerWithTeam extends Omit<Player, 'team_id' | 'team_name'> {
  /** Team ID the player belongs to */
  teamId: string;
  
  /** Team name */
  teamName: string;
  
  /** Player's rank within the team (1-6) */
  rank: number;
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
