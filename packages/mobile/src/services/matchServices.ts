// matchServices.ts
// Central location for all match-related service functions
import { SupabaseClient } from '@supabase/supabase-js';
// import type { TeamInfo } from '@saps-golf/shared'; // Not currently used

export interface MobileMatchCard {
  id: string;
  home_team: { id: string; name: string };
  away_team: { id: string; name: string };
  match_date: string;
  tee_time: string;
  course: { id: string; name: string };
  status: 'upcoming' | 'completed';
}

export class MatchServices {
  supabase: SupabaseClient;

  constructor(supabase: SupabaseClient) {
    this.supabase = supabase;
  }

  /**
   * Get all upcoming matches for the player's team(s).
   */
  async getUpcomingMatchesForPlayerTeams(playerId: string): Promise<MobileMatchCard[]> {
    // 1. Get player's team(s)
    const { data: teamPlayer, error: teamPlayerError } = await this.supabase
      .from('team_players')
      .select('team_id')
      .eq('player_id', playerId);
    if (teamPlayerError || !teamPlayer?.length) return [];
    const teamIds = teamPlayer.map((tp: any) => tp.team_id);

    // 2. Query matches table for all future matches involving those teams
    const { data: matches, error: matchesError } = await this.supabase
      .from('matches')
      .select('id, date, tee_time, course, home_team_id, away_team_id, home_team:home_team_id(id, name), away_team:away_team_id(id, name)')
      .or(teamIds.map((tid: string) => `home_team_id.eq.${tid},away_team_id.eq.${tid}`).join(','))
      .gt('date', new Date().toISOString())
      .order('date', { ascending: true });
    if (matchesError || !matches) return [];
    return matches.map((m: any) => ({
      id: m.id,
      home_team: m.home_team || { id: m.home_team_id, name: 'Home' },
      away_team: m.away_team || { id: m.away_team_id, name: 'Away' },
      match_date: m.date,
      tee_time: m.tee_time || '',
      course: { id: '', name: m.course || 'Course TBD' },
      status: 'upcoming',
    }));
  }

  /**
   * Get all completed matches for the player (from player_matches table).
   */
  async getCompletedMatchesForPlayer(playerId: string): Promise<MobileMatchCard[]> {
    const { data: playerMatches, error } = await this.supabase
      .from('player_matches')
      .select('match_id, match:match_id(id, date, tee_time, course, home_team_id, away_team_id, home_team:home_team_id(id, name), away_team:away_team_id(id, name))')
      .eq('player_id', playerId);
    if (error || !playerMatches) return [];
    return playerMatches.map((pm: any) => ({
      id: pm.match.id,
      home_team: pm.match.home_team || { id: pm.match.home_team_id, name: 'Home' },
      away_team: pm.match.away_team || { id: pm.match.away_team_id, name: 'Away' },
      match_date: pm.match.date,
      tee_time: pm.match.tee_time || '',
      course: { id: '', name: pm.match.course || 'Course TBD' },
      status: 'completed',
    }));
  }
}

export default MatchServices;
