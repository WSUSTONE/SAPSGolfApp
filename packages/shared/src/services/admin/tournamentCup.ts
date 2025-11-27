import { SupabaseClient, PostgrestError } from '@supabase/supabase-js';
import type { Database } from '../../types/supabase';
import { TournamentService } from './tournament';
import { AdminOperationResult } from '../../types/admin';
import {
  TournamentDaySchedule,
  TournamentPlayer,
  UpsertTournamentPlayerPointInput,
} from '../../types/tournament';

type TeamRoster = {
  teamId: string;
  teamName?: string | null;
  players: TournamentPlayer[];
};

type PlayerMetadata = {
  tournament_player_id: string;
  player_id: string;
  name?: string | null;
};

export class TournamentCupService {
  constructor(
    private readonly supabase: SupabaseClient<Database>,
    private readonly tournamentService: TournamentService = new TournamentService(supabase)
  ) {}

  async generateCupMatches(
    tournamentId: string
  ): Promise<AdminOperationResult<{ matchesCreated: number }>> {
    try {
      const [scheduleResult, playersResult] = await Promise.all([
        this.tournamentService.getTournamentSchedule(tournamentId),
        this.tournamentService.getTournamentPlayers(tournamentId),
      ]);

      if (!scheduleResult.success || !scheduleResult.data) {
        throw scheduleResult.error ?? new Error('Failed to load tournament schedule');
      }

      if (!playersResult.success || !playersResult.data) {
        throw playersResult.error ?? new Error('Failed to load tournament players');
      }

      const teamRosters = this.buildTeamRosters(playersResult.data);
      const teamIds = Array.from(teamRosters.keys());

      if (teamIds.length < 2) {
        throw new Error('At least two teams with assigned players are required to generate cup matches.');
      }

      const [homeTeamId, awayTeamId] = teamIds;
      const homeRoster = teamRosters.get(homeTeamId)!;
      const awayRoster = teamRosters.get(awayTeamId)!;

      let matchesCreated = 0;

      for (const day of scheduleResult.data) {
        matchesCreated += await this.processDaySessions(
          day,
          homeRoster,
          awayRoster
        );
      }

      return {
        success: true,
        data: { matchesCreated },
        error: null,
      };
    } catch (error) {
      console.error('Error generating cup matches:', error);
      return {
        success: false,
        data: null,
        error: error as PostgrestError | Error,
      };
    }
  }

  async recordPlayerPoints(
    entries: UpsertTournamentPlayerPointInput[]
  ): Promise<AdminOperationResult<{ entriesUpserted: number }>> {
    if (!entries.length) {
      return {
        success: true,
        data: { entriesUpserted: 0 },
        error: null,
      };
    }

    try {
      let entriesUpserted = 0;

      for (const entry of entries) {
        const { error } = await (this.supabase as SupabaseClient<any>).rpc('upsert_tournament_player_points', {
          p_tournament_id: entry.tournament_id,
          p_player_id: entry.player_id,
          p_points: entry.points,
          p_points_source: entry.points_source ?? 'team',
          p_team_id: entry.team_id ?? null,
          p_tournament_session_id: entry.tournament_session_id ?? null,
          p_session_match_id: entry.session_match_id ?? null,
          p_metadata: entry.metadata ?? {},
        });

        if (error) {
          throw error;
        }

        entriesUpserted += 1;
      }

      return {
        success: true,
        data: { entriesUpserted },
        error: null,
      };
    } catch (error) {
      console.error('Error recording player points:', error);
      return {
        success: false,
        data: null,
        error: error as PostgrestError | Error,
      };
    }
  }

  private async processDaySessions(
    day: TournamentDaySchedule,
    homeRoster: TeamRoster,
    awayRoster: TeamRoster
  ): Promise<number> {
    if (!day.sessions?.length) {
      return 0;
    }

    let matchesCreated = 0;

    for (const session of day.sessions) {
      if (!session.is_team_format || !session.id) {
        continue;
      }

      const playersPerSide = this.getPlayersPerSide(session.match_format);
      if (playersPerSide <= 0) {
        continue;
      }

      await this.deleteExistingSessionMatches(session.id);

      const homeChunks = this.chunkPlayers(homeRoster.players, playersPerSide);
      const awayChunks = this.chunkPlayers(awayRoster.players, playersPerSide);
      const maxPossibleMatches = Math.min(homeChunks.length, awayChunks.length);
      const targetMatches = session.max_matches ?? maxPossibleMatches;
      const matchesToCreate = Math.min(targetMatches, maxPossibleMatches);

      for (let i = 0; i < matchesToCreate; i++) {
        const homePlayers = homeChunks[i];
        const awayPlayers = awayChunks[i];

        const metadata = {
          home_team_id: homeRoster.teamId,
          away_team_id: awayRoster.teamId,
          home_team_name: homeRoster.teamName,
          away_team_name: awayRoster.teamName,
          home_players: this.toPlayerMetadata(homePlayers),
          away_players: this.toPlayerMetadata(awayPlayers),
        };

        const { error } = await (this.supabase as SupabaseClient<any>).rpc('insert_tournament_session_match', {
          p_tournament_id: day.tournament_id,
          p_tournament_day_id: day.id,
          p_tournament_session_id: session.id,
          p_sequence_number: i + 1,
          p_home_team_id: homeRoster.teamId,
          p_away_team_id: awayRoster.teamId,
          p_match_format: session.match_format,
          p_course_id: session.course_id ?? day.course_id ?? null,
          p_points_per_match: session.points_per_match ?? 1,
          p_metadata: metadata,
        });

        if (error) {
          throw error;
        }

        matchesCreated += 1;
      }
    }

    return matchesCreated;
  }

  private buildTeamRosters(players: TournamentPlayer[]): Map<string, TeamRoster> {
    const map = new Map<string, TeamRoster>();

    players.forEach((player) => {
      if (!player.team_id) return;

      if (!map.has(player.team_id)) {
        map.set(player.team_id, {
          teamId: player.team_id,
          teamName: player.team?.name ?? player.team?.team?.name ?? null,
          players: [],
        });
      }

      map.get(player.team_id)!.players.push(player);
    });

    for (const roster of map.values()) {
      roster.players.sort((a, b) => {
        const positionA = a.position ?? Number.MAX_SAFE_INTEGER;
        const positionB = b.position ?? Number.MAX_SAFE_INTEGER;
        if (positionA !== positionB) {
          return positionA - positionB;
        }
        const nameA = a.player?.name ?? '';
        const nameB = b.player?.name ?? '';
        return nameA.localeCompare(nameB);
      });
    }

    return map;
  }

  private chunkPlayers(players: TournamentPlayer[], size: number): TournamentPlayer[][] {
    const groups: TournamentPlayer[][] = [];
    if (size <= 0) return groups;

    for (let i = 0; i + size <= players.length; i += size) {
      groups.push(players.slice(i, i + size));
    }
    return groups;
  }

  private toPlayerMetadata(players: TournamentPlayer[]): PlayerMetadata[] {
    return players.map((player) => ({
      tournament_player_id: player.id,
      player_id: player.player_id,
      name: player.player?.name,
    }));
  }

  private getPlayersPerSide(matchFormat: string): number {
    switch (matchFormat) {
      case 'singles':
        return 1;
      case 'foursomes':
      case 'fourball':
      case 'scramble':
      case 'best_ball':
      case 'shamble':
        return 2;
      default:
        return 2;
    }
  }

  private async deleteExistingSessionMatches(sessionId: string): Promise<void> {
    const { error } = await (this.supabase as SupabaseClient<any>)
      .from('tournament_session_matches')
      .delete()
      .eq('tournament_session_id', sessionId);

    if (error) {
      throw error;
    }
  }
}
