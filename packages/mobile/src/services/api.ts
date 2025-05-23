import { supabase } from './supabase';

export const getTodaysMatches = async () => {
  const today = new Date().toISOString().split('T')[0];
  
  const { data, error } = await supabase
    .from('matches')
    .select(`
      *,
      home_team:home_team_id(*),
      away_team:away_team_id(*),
      course:course_id(*)
    `)
    .eq('date', today)
    .order('tee_time', { ascending: true });

  if (error) throw error;
  return data;
};

export const getMatchDetails = async (matchId: string) => {
  const { data, error } = await supabase
    .from('matches')
    .select(`
      *,
      home_team:home_team_id(*),
      away_team:away_team_id(*),
      course:course_id(*),
      player_matches(
        *,
        player:player_id(*)
      )
    `)
    .eq('id', matchId)
    .single();

  if (error) throw error;
  return data;
};

export const submitScores = async (matchId: string, playerId: string, scores: Record<number, number>) => {
  const { data, error } = await supabase
    .from('scores')
    .upsert(
      Object.entries(scores).map(([holeNumber, score]) => ({
        match_id: matchId,
        player_id: playerId,
        hole_number: parseInt(holeNumber, 10),
        score,
      })),
      { onConflict: 'match_id,player_id,hole_number' }
    )
    .select();

  if (error) throw error;
  return data;
};
