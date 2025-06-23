// src/utils/matchTransformers.ts
import {NinePlayed, UpcomingMatch, CompletedMatch, MatchStatus } from '@saps-golf/shared';

export interface TransformedMatch {
  id: string;
  match_id: string;
  player_name: string;
  opponent_name: string;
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

export const transformUpcomingMatch = (
  match: UpcomingMatch, 
  currentPlayerId: string
): TransformedMatch => {
  const isHomeTeam = match.player_id === currentPlayerId;
  
  return {
    id: match.match_id,
    match_id: match.match_id,
    player_name: (isHomeTeam ? match.player_name : match.opponent_name) || 'Unknown Player',
    opponent_name: (isHomeTeam ? match.opponent_name : match.player_name) || 'Unknown Opponent',
    course_name: match.course_name || 'Unknown Course',
    date: match.date,
    tee_time: match.tee_time || '',
    status: match.status,
    player_points: 0,
    opponent_points: 0,
    player_gross_score: 0,
    opponent_gross_score: 0,
    player_net_score: 0,
    opponent_net_score: 0,
    nine_played: match.nine_played || NinePlayed.Front // Default to 'front' if not specified
  };
};

export const transformCompletedMatch = (
  match: CompletedMatch,
  currentPlayerId: string
): TransformedMatch => {
  const isHomeTeam = match.player_id === currentPlayerId;
  const playerPoints = isHomeTeam ? match.player_points : match.opponent_points;
  const opponentPoints = isHomeTeam ? match.opponent_points : match.player_points;

  return {
    id: match.match_id,
    match_id: match.match_id,
    player_name: (isHomeTeam ? match.player_name : match.opponent_name) || 'Unknown Player',
    opponent_name: (isHomeTeam ? match.opponent_name : match.player_name) || 'Unknown Opponent',
    course_name: match.course_name || 'Unknown Course',
    date: match.date,
    tee_time: match.tee_time || '',
    status: match.status,
    player_points: playerPoints,
    opponent_points: opponentPoints,
    player_gross_score: match.player_gross_score,
    opponent_gross_score: match.opponent_gross_score,
    player_net_score: match.player_net_score,
    opponent_net_score: match.opponent_net_score,
    nine_played: match.nine_played || NinePlayed.Front // Default to 'front' if not specified
  };
};

// Helper function to transform an array of matches
export const transformMatchList = <T extends UpcomingMatch | CompletedMatch>(
  matches: T[],
  currentPlayerId: string,
  isCompleted: boolean
): TransformedMatch[] => {
  return matches.map(match => 
    isCompleted 
      ? transformCompletedMatch(match as CompletedMatch, currentPlayerId)
      : transformUpcomingMatch(match as UpcomingMatch, currentPlayerId)
  );
};