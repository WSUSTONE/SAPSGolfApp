// src/utils/matchTransformers.ts
import { UpcomingMatch, CompletedMatch } from '@saps-golf/shared';

export interface TransformedMatch {
  id: string;
  match_id: string;
  player_name: string;
  opponent_name: string;
  course_name: string;
  date: string;
  tee_time: string;
  status: 'upcoming' | 'completed' | 'in_progress';
  player_points: number;
  opponent_points: number;
  player_gross_score: number;
  opponent_gross_score: number;
  player_net_score: number;
  opponent_net_score: number;
  nine_played: 'front' | 'back';
}

export const transformUpcomingMatch = (
  match: UpcomingMatch, 
  currentPlayerId: string
): TransformedMatch => {
  const isHomeTeam = match.home_team_id === currentPlayerId;
  
  return {
    id: match.match_id,
    match_id: match.match_id,
    player_name: isHomeTeam ? match.home_team_name : match.away_team_name,
    opponent_name: isHomeTeam ? match.away_team_name : match.home_team_name,
    course_name: match.course_name,
    date: match.date,
    tee_time: match.tee_time,
    status: match.status === 'scheduled' ? 'upcoming' : 
            match.status === 'in_progress' ? 'in_progress' : 'upcoming',
    player_points: 0,
    opponent_points: 0,
    player_gross_score: 0,
    opponent_gross_score: 0,
    player_net_score: 0,
    opponent_net_score: 0,
    nine_played: match.nine_played
  };
};

export const transformCompletedMatch = (
  match: CompletedMatch,
  currentPlayerId: string
): TransformedMatch => {
  const isHomeTeam = match.home_team_id === currentPlayerId;
  const playerPoints = isHomeTeam ? match.player_points : match.opponent_points;
  const opponentPoints = isHomeTeam ? match.opponent_points : match.player_points;

  return {
    id: match.match_id,
    match_id: match.match_id,
    player_name: isHomeTeam ? match.home_team_name : match.away_team_name,
    opponent_name: isHomeTeam ? match.away_team_name : match.home_team_name,
    course_name: match.course_name,
    date: match.date,
    tee_time: match.tee_time,
    status: 'completed',
    player_points: playerPoints,
    opponent_points: opponentPoints,
    player_gross_score: match.player_gross_score,
    opponent_gross_score: match.opponent_gross_score,
    player_net_score: match.player_net_score,
    opponent_net_score: match.opponent_net_score,
    nine_played: match.nine_played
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