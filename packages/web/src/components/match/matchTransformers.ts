// src/components/match/matchTransformers.ts
import { PlayerMatchExtended, NinePlayed, MatchStatus } from '@saps-golf/core';

/**
 * Defines the shape of a match object after transformation, suitable for UI components.
 */
export interface TransformedMatch {
  id: string;
  match_id: string;
  player_match_id?: string; // Optional reference to the player_matches.id
  player_name: string;
  player_handicap?: number;
  opponent_id?: string;
  opponent_name: string;
  opponent_handicap?: number;
  opponent_team_name?: string;
  course_name: string;
  date: string;
  tee_time: string;
  status: MatchStatus;
  player_points: number;
  opponent_points: number;
  player_gross_score: number;
  opponent_gross_score: number;
  player_net_score: number;
  opponent_net_score: number;
  nine_played: NinePlayed;
}

/**
 * Transforms a single PlayerMatchExtended object into a TransformedMatch object.
 * The PlayerMatchExtended view is already from the player's perspective, so no field swapping is needed.
 * @param match - The match data from the optimized view.
 * @returns A match object formatted for the UI.
 */
export const transformPlayerMatchExtended = (
  match: PlayerMatchExtended
): TransformedMatch => {
  return {
    id: match.id, // Use player_matches.id as unique key to avoid duplicates
    match_id: match.match_id,
    player_match_id: match.id, // Keep the player_matches.id for reference if needed
    player_name: match.player_name || 'N/A',
    player_handicap: match.player_handicap,
    opponent_id: match.opponent_id,
    opponent_name: match.opponent_name || 'N/A',
    opponent_handicap: match.opponent_handicap,
    opponent_team_name: match.opponent_team_name,
    course_name: match.course_name || 'TBD',
    date: match.date,
    tee_time: match.tee_time || '',
    status: match.status,
    player_points: match.points || 0,
    opponent_points: match.opponent_points || 0,
    player_gross_score: match.gross_score || 0,
    opponent_gross_score: match.opponent_gross_score || 0,
    player_net_score: match.net_score || 0,
    opponent_net_score: match.opponent_net_score || 0,
    nine_played: match.nine_played || NinePlayed.Front,
  };
};

/**
 * Transforms a list of PlayerMatchExtended objects into a list of TransformedMatch objects.
 * @param matches - An array of matches from the optimized view.
 * @returns An array of match objects formatted for the UI.
 */
export const transformMatchList = (
  matches: PlayerMatchExtended[],
): TransformedMatch[] => {
  if (!matches) {
    return [];
  }
  return matches.map(transformPlayerMatchExtended);
};