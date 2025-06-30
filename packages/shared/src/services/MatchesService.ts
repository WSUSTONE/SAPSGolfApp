// packages/shared/src/services/MatchesService.ts

import { SupabaseClient } from '@supabase/supabase-js';
import { ServiceFactory } from './serviceFactory';
import {
  MatchDetails,
  PlayerMatchup,
  MatchStatus,
  PlayerMatchView,
  PlayerMatchExtended,
  UpcomingMatch,
  CompletedMatch,
  InProgressMatch,
} from '../types/matchInterfaces';
import { NinePlayed } from '../types/enums';
import { CourseHole } from '../types';

// Re-export types for backward compatibility
export type {
  PlayerMatchView,
  PlayerMatchExtended,
  UpcomingMatch,
  CompletedMatch,
  InProgressMatch,
};

/**
 * Service for optimized match-related operations using database views and RPCs
 */
export class MatchesService {
  private supabase: SupabaseClient;
  private factory: ServiceFactory;

  constructor(supabase: SupabaseClient, factory: ServiceFactory) {
    this.supabase = supabase;
    this.factory = factory;
  }

  async getCourseHoles(
    courseId: string,
    teeId: string,
    ninePlayed: NinePlayed
  ): Promise<CourseHole[]> {
    try {
      const { data: holes, error } = await this.supabase.rpc('get_course_holes', {
        p_course_id: courseId,
        p_tee_id: teeId,
      });

      if (error) {
        console.error('Error fetching course holes:', error);
        return [];
      }

      if (!holes || holes.length === 0) {
        return [];
      }

      const typedHoles = holes as CourseHole[];

      if (ninePlayed === NinePlayed.Front) {
        return typedHoles.slice(0, 9);
      } else {
        return typedHoles.slice(9, 18);
      }
    } catch (error) {
      console.error('Error in getCourseHoles:', error);
      return [];
    }
  }

  async getUpcomingMatchesForTeam(teamId: string): Promise<UpcomingMatch[]> {
    try {
      const { data, error } = await this.supabase.rpc(
        'get_team_matches_by_status',
        {
          p_team_id: teamId,
          p_statuses: [MatchStatus.Scheduled, MatchStatus.Pending],
        }
      );

      if (error) {
        console.error('Error fetching upcoming matches for team:', error);
        return [];
      }

      if (!data) {
        return [];
      }

      return data.map((m: any) => this.mapRpcMatchToTypedMatch<UpcomingMatch>(m));
    } catch (error) {
      console.error('Critical error in getUpcomingMatchesForTeam:', error);
      return [];
    }
  }

  private async getPlayerMatchesByStatus(
    playerId: string,
    statuses: string[]
  ): Promise<any[]> {
    try {
      const { data, error } = await this.supabase.rpc('get_player_matches_by_status', {
        p_player_id: playerId,
        p_statuses: statuses,
      });

      if (error) {
        console.error(`Error fetching matches with statuses ${statuses.join(', ')}:`, error);
        return [];
      }
      return data || [];
    } catch (error) {
      console.error('Error in getPlayerMatchesByStatus:', error);
      return [];
    }
  }

  private mapRpcMatchToTypedMatch<T>(matchData: any): T {
    return {
      id: matchData.id,
      match_id: matchData.match_id,
      date: matchData.date,
      course_id: matchData.course_id,
      tee_id: matchData.tee_id,
      course_name: matchData.course_name,
      week_number: matchData.week_number,
      status: matchData.status,
      tee_time: matchData.tee_time,
      player_id: matchData.player_id,
      player_name: matchData.player_name,
      player_hcp: matchData.player_hcp,
      opponent_hcp: matchData.opponent_hcp,
      position: matchData.position,
      team_id: matchData.team_id,
      team_name: matchData.team_name,
      opponent_team_name: matchData.opponent_team_name,
      opponent_team_id: matchData.opponent_team_id,
      opponent_id: matchData.opponent_id,
      opponent_name: matchData.opponent_name,
      nine_played: matchData.nine_played,
      created_at: matchData.created_at,
      updated_at: matchData.updated_at,
      player_points: matchData.points,
      player_gross_score: matchData.gross_score,
      player_net_score: matchData.net_score,
      opponent_points: matchData.opponent_points,
      opponent_gross_score: matchData.opponent_gross_score,
      opponent_net_score: matchData.opponent_net_score,
    } as T;
  }

  async getPlayerUpcomingMatches(playerId: string): Promise<UpcomingMatch[]> {
    const matches = await this.getPlayerMatchesByStatus(playerId, [
      MatchStatus.Pending,
      MatchStatus.Scheduled,
    ]);
    return matches.map((m: any) => this.mapRpcMatchToTypedMatch<UpcomingMatch>(m));
  }

  async getPlayerInProgressMatch(playerId: string): Promise<InProgressMatch | null> {
    const matches = await this.getPlayerMatchesByStatus(playerId, [
      MatchStatus.InProgress,
    ]);
    if (!matches || matches.length === 0) {
      return null;
    }
    return this.mapRpcMatchToTypedMatch<InProgressMatch>(matches[0]);
  }

  async getPlayerCompletedMatches(playerId: string): Promise<CompletedMatch[]> {
    const matches = await this.getPlayerMatchesByStatus(playerId, [
      MatchStatus.Completed,
    ]);
    return matches.map((m: any) => this.mapRpcMatchToTypedMatch<CompletedMatch>(m));
  }

  async getMatchById(matchId: string): Promise<MatchDetails | null> {
    console.log(`[MatchesService] getMatchById called with matchId: ${matchId}`);

    const { data, error } = await this.supabase.rpc('get_match_details', { p_match_id: matchId });

    if (error) {
      console.error('[MatchesService] Error from get_match_details RPC:', error);
      return null;
    }

    if (!data || data.length === 0) {
      console.warn('[MatchesService] No data returned from get_match_details for matchId:', matchId);
      return null;
    }

    console.log('[MatchesService] Raw data received from get_match_details:', JSON.stringify(data, null, 2));

    const matchDetails = data[0];

    // Handle case where a match exists but has no player matchups yet (all player-related fields will be null)
    const playerMatches: PlayerMatchup[] = (data[0].player_match_id !== null) 
      ? data.map((pm: any) => ({
          id: pm.player_match_id,
          player_id: pm.player_id,
          player_name: pm.player_name,
          opponent_id: pm.opponent_id,
          opponent_name: pm.opponent_name,
          tee_time: pm.tee_time,
          nine_played: pm.nine_played,
        }))
      : [];

    return { ...matchDetails, player_matches: playerMatches };
  }
}
