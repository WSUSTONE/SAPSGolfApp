/**
 * Represents a single score entry in the database
 * Maps to the 'scores' table in the database
 */
export interface Score {
  /** Unique identifier */
  id: string;
  /** Foreign key to matches.id */
  match_id: string;
  /** Foreign key to players.id */
  player_id: string;
  /** Foreign key to players.id for opponent */
  opponent_id: string;
  /** Hole number (1-9) */
  hole_number: number;
  /** Gross score for the hole */
  gross_score: number;
  /** When the record was created */
  created_at?: string;
  /** When the record was last updated */
  updated_at?: string;
}

/**
 * Represents hole information for scoring
 */
export interface Hole {
  /** Hole number (1-9) */
  number: number;
  /** Par for the hole */
  par: number;
  /** Stroke index for handicap purposes */
  strokeIndex: number;
  /** Yardage for the hole */
  yards?: number;
}

/**
 * Represents a score for a single hole
 */
export interface HoleScore {
  /** Hole number (1-9) */
  holeNumber: number;
  /** Player's score for the hole */
  score: number | null;
}

// Type for hole numbers (1-9)
export type HoleNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

// Represents scores for all 9 holes for a single player
export type PlayerScores = {
  [K in HoleNumber]: number | null;
};

/**
 * Represents all scores for a head-to-head match
 * - id: Matches player_matches.id
 * - player: Scores for the player (holes 1-9)
 * - opponent: Scores for the opponent (holes 1-9)
 * - updated_at: Timestamp of last update
 */
export interface MatchScores {
  id: string;
  player: PlayerScores;
  opponent: PlayerScores;
  updated_at?: string;
}

/**
 * Parameters for updating a score
 */
export interface UpdateScoreParams {
  /** The match ID (matches player_matches.id) */
  matchId: string;
  /** The hole number (1-9) */
  holeNumber: HoleNumber;
  /** The score to set */
  score: number | null;
  /** Whether this is the player's score (true) or opponent's (false) */
  isPlayer: boolean;
  /** Optional user ID for audit purposes */
  userId?: string;
}

// Helper types for score operations
export type HoleScores = Record<number, number | null>;
export type MatchScoresMap = Record<string, MatchScores>;

// Utility functions for working with scores
export const createEmptyScores = (): PlayerScores => ({
  1: null, 2: null, 3: null, 4: null, 5: null,
  6: null, 7: null, 8: null, 9: null
});

export const createEmptyMatchScores = (matchId: string): MatchScores => ({
  id: matchId,
  player: createEmptyScores(),
  opponent: createEmptyScores()
});

export const getHoleScore = (
  scores: MatchScores, 
  hole: HoleNumber, 
  isPlayer: boolean
): number | null => {
  return isPlayer ? scores.player[hole] : scores.opponent[hole];
};

export const setHoleScore = (
  scores: MatchScores,
  hole: HoleNumber,
  score: number | null,
  isPlayer: boolean
): MatchScores => {
  const updated = { ...scores };
  const target = isPlayer ? 'player' : 'opponent';
  updated[target] = { ...updated[target], [hole]: score };
  updated.updated_at = new Date().toISOString();
  return updated;
};

/**
 * Response type for score operations
 */
export interface ScoreResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * Legacy types for backward compatibility
 * These types maintain compatibility with existing code while we transition to the new schema
 */

// Alias for MatchScores (singular vs plural naming convention difference)
export type MatchScore = MatchScores;

// Legacy request/response types for backward compatibility
export interface SetPlayerScoreRequest {
  matchId: string;
  holeNumber: HoleNumber;
  score: number | null;
  isPlayer: boolean;
}

export interface GetPlayerRoundRequest {
  matchId: string;
  playerId: string;
}

export interface GetMatchScoresRequest {
  matchId: string;
}

// Round-related types for backward compatibility
export type RoundType = 'front' | 'back';
export type RoundStatus = 'active' | 'completed';

// Legacy PlayerRound type for backward compatibility
export interface PlayerRound {
  id: string;
  playerId: string;
  matchId: string;
  roundType: RoundType;
  status: RoundStatus;
  scores: PlayerScores;
  updatedAt?: string;
}