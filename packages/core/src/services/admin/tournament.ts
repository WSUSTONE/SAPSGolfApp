import { SupabaseClient, PostgrestError } from "@supabase/supabase-js";
import { Database, Json } from "../../types/supabase";
import { AdminOperationResult } from "../../types/admin";
import { TournamentRepository } from "../tournamentRepository";
import { ServiceFactory } from "../serviceFactory";

import {
  Tournament as SharedTournament,
  TournamentPlayer as SharedTournamentPlayer,
  TournamentTeam as SharedTournamentTeam,
  TournamentRound as SharedTournamentRound,
  TournamentDaySchedule,
  TournamentFormatCategory,
  TournamentFormatSubtype,
  TournamentIndividualConfig,
  TournamentSession,
  TournamentTeamConfig,
  CreateTournamentInput,
  UpsertTournamentDayInput,
  UpsertTournamentIndividualConfigInput,
  UpsertTournamentTeamConfigInput,
  TournamentSessionMatch,
  InsertTournamentSessionMatchInput,
  UpdateTournamentSessionMatchInput
} from '../../types/tournament';

export class TournamentService {
    private supabase: SupabaseClient<Database>;
    private tournamentRepo: TournamentRepository;
    private factory?: ServiceFactory;

    constructor(supabaseClient: SupabaseClient<Database>, factory?: ServiceFactory) {
        this.supabase = supabaseClient;
        this.factory = factory;
        // Pass the factory directly as it's already optional in TournamentRepository
        this.tournamentRepo = new TournamentRepository(supabaseClient, factory || null);
    }

     /**
       * Get a specific tournament by its ID
       */
      async getTournamentById(tournamentId: string): Promise<AdminOperationResult<SharedTournament | null>> {
        try {
          const { data, error } = await this.supabase
            .from('tournaments')
            .select(`
              *,
              is_registration_open,
              season:season_id (id, name),
              course:course_id (id, name, city, state, country)
            `)
            .eq('id', tournamentId)
            .maybeSingle();
    
          if (error) throw error;
    
          return {
            data: data as SharedTournament | null,
            error: null,
            success: true
          };
        } catch (error) {
          console.error(`Error fetching tournament by ID ${tournamentId}:`, error);
          return {
            data: null,
            error: error as PostgrestError | Error,
            success: false
          };
        }
      }

      async updateTournamentSessionMatch(
        input: UpdateTournamentSessionMatchInput
      ): Promise<AdminOperationResult<TournamentSessionMatch>> {
        try {
          const { data, error } = await (this.supabase as SupabaseClient<any>).rpc('update_tournament_session_match', {
            p_id: input.id,
            p_sequence_number: input.sequence_number,
            p_home_team_id: input.home_team_id,
            p_away_team_id: input.away_team_id,
            p_match_format: input.match_format,
            p_course_id: input.course_id ?? null,
            p_points_per_match: input.points_per_match ?? 1,
            p_tee_time: input.tee_time ?? null,
            p_metadata: input.metadata ?? {},
          });

          if (error) throw error;

          return {
            success: true,
            data: (Array.isArray(data) ? data[0] : data) as TournamentSessionMatch,
            error: null,
          };
        } catch (error) {
          console.error('Error updating tournament session match:', error);
          return {
            success: false,
            data: null,
            error: error as PostgrestError | Error,
          };
        }
      }

      async getTournamentSessionMatches(
        tournamentId: string,
        sessionId?: string
      ): Promise<AdminOperationResult<TournamentSessionMatch[]>> {
        try {
          let query = this.supabase
            .from('tournament_session_matches')
            .select('*')
            .eq('tournament_id', tournamentId)
            .order('sequence_number', { ascending: true });

          if (sessionId) {
            query = query.eq('tournament_session_id', sessionId);
          }

          const { data, error } = await query;

          if (error) throw error;

          return {
            success: true,
            data: (data as TournamentSessionMatch[]) || [],
            error: null,
          };
        } catch (error) {
          console.error('Error fetching tournament session matches:', error);
          return {
            success: false,
            data: null,
            error: error as PostgrestError | Error,
          };
        }
      }

      async insertTournamentSessionMatch(
        input: InsertTournamentSessionMatchInput
      ): Promise<AdminOperationResult<TournamentSessionMatch>> {
        try {
          const { data, error } = await (this.supabase as SupabaseClient<any>).rpc('insert_tournament_session_match', {
            p_tournament_id: input.tournament_id,
            p_tournament_day_id: input.tournament_day_id,
            p_tournament_session_id: input.tournament_session_id,
            p_sequence_number: input.sequence_number,
            p_home_team_id: input.home_team_id,
            p_away_team_id: input.away_team_id,
            p_match_format: input.match_format,
            p_course_id: input.course_id ?? null,
            p_points_per_match: input.points_per_match ?? 1,
            p_tee_time: input.tee_time ?? null,
            p_metadata: input.metadata ?? {},
          });

          if (error) throw error;

          return {
            success: true,
            data: (Array.isArray(data) ? data[0] : data) as TournamentSessionMatch,
            error: null,
          };
        } catch (error) {
          console.error('Error inserting tournament session match:', error);
          return {
            success: false,
            data: null,
            error: error as PostgrestError | Error,
          };
        }
      }
    
      /**
       * Get teams participating in a tournament
       */
      async getTournamentTeams(tournamentId: string): Promise<AdminOperationResult<SharedTournamentTeam[]>> {
        try {
          const { data, error } = await this.supabase
            .from('tournament_teams')
            .select(`
              *,
              members:tournament_players!team_id (
                *,
                player:players (*)
              )
            `)
            .eq('tournament_id', tournamentId)
            .order('name', { ascending: true });
    
          if (error) throw error;
    
          return {
            data: (data as SharedTournamentTeam[]) || [],
            error: null,
            success: true
          };
        } catch (error) {
          console.error(`Error fetching teams for tournament ${tournamentId}:`, error);
          return {
            data: null,
            error: error as PostgrestError | Error,
            success: false
          };
        }
      }

      async getTournamentsBySeason(seasonId: string): Promise<AdminOperationResult<SharedTournament[]>> {
        try {
          const { data, error } = await this.supabase
            .from('tournaments')
            .select(`
              *,
              season:season_id (id, name),
              course:course_id (id, name)
            `)
            .eq('season_id', seasonId)
            .order('start_date', { ascending: true });

          if (error) throw error;

          return {
            success: true,
            data: (data as SharedTournament[]) || [],
            error: null,
          };
        } catch (error) {
          console.error(`Error fetching tournaments for season ${seasonId}:`, error);
          return {
            success: false,
            data: null,
            error: error as PostgrestError | Error,
          };
        }
      }

      async createTournamentTeam(
        tournamentId: string,
        input: { 
          name: string; 
          position?: number | null;
          points_to_win?: number | null;
          is_defending_champion?: boolean;
        }
      ): Promise<AdminOperationResult<SharedTournamentTeam>> {
        try {
          const { data, error } = await this.supabase.rpc('create_tournament_team' as any, {
            p_tournament_id: tournamentId,
            p_name: input.name,
            p_position: input.position ?? null,
            p_points_to_win: input.points_to_win ?? null,
            p_is_defending_champion: input.is_defending_champion ?? false,
          });

          if (error) throw error;

          const createdTeam = (Array.isArray(data) ? data[0] : data) as SharedTournamentTeam | null;
          if (!createdTeam?.id) {
            throw new Error('create_tournament_team RPC returned no team');
          }

          const { data: enrichedTeam, error: fetchError } = await this.supabase
            .from('tournament_teams')
            .select(`
              *,
              members:tournament_players!team_id (
                *,
                player:players (*)
              )
            `)
            .eq('id', createdTeam.id)
            .single();

          if (fetchError) throw fetchError;

          return {
            success: true,
            data: enrichedTeam as SharedTournamentTeam,
            error: null,
          };
        } catch (error) {
          console.error('Error creating tournament team:', error);
          return {
            success: false,
            data: null,
            error: error as PostgrestError | Error,
          };
        }
      }

      async updateTournamentTeam(
        teamId: string,
        input: { 
          name?: string; 
          position?: number | null;
          points_to_win?: number | null;
          is_defending_champion?: boolean;
        }
      ): Promise<AdminOperationResult<SharedTournamentTeam>> {
        try {
          const { error } = await this.supabase.rpc('update_tournament_team' as any, {
            p_team_id: teamId,
            p_name: typeof input.name === 'undefined' ? null : input.name,
            p_position: typeof input.position === 'undefined' ? null : input.position,
            p_points_to_win: typeof input.points_to_win === 'undefined' ? null : input.points_to_win,
            p_is_defending_champion: typeof input.is_defending_champion === 'undefined' ? null : input.is_defending_champion,
          });

          if (error) throw error;

          const { data: updatedTeam, error: fetchError } = await this.supabase
            .from('tournament_teams')
            .select(`
              *,
              members:tournament_players!team_id (
                *,
                player:players (*)
              )
            `)
            .eq('id', teamId)
            .single();

          if (fetchError) throw fetchError;

          return {
            success: true,
            data: updatedTeam as SharedTournamentTeam,
            error: null,
          };
        } catch (error) {
          console.error(`Error updating tournament team ${teamId}:`, error);
          return {
            success: false,
            data: null,
            error: error as PostgrestError | Error,
          };
        }
      }

      async deleteTournamentTeam(teamId: string): Promise<AdminOperationResult<{ id: string }>> {
        try {
          const { data, error } = await this.supabase.rpc('delete_tournament_team' as any, {
            p_team_id: teamId,
          });

          if (error) throw error;

          const deletedId = Array.isArray(data) ? data[0]?.id ?? teamId : data?.id ?? teamId;

          return {
            success: true,
            data: { id: deletedId },
            error: null,
          };
        } catch (error) {
          console.error(`Error deleting tournament team ${teamId}:`, error);
          return {
            success: false,
            data: null,
            error: error as PostgrestError | Error,
          };
        }
      }

      async assignPlayersToTeam(
        tournamentId: string,
        teamId: string,
        tournamentPlayerIds: string[]
      ): Promise<AdminOperationResult<{ updated: number }>> {
        if (!tournamentPlayerIds?.length) {
          return { success: true, data: { updated: 0 }, error: null };
        }

        try {
          const { data, error } = await this.supabase.rpc('assign_tournament_players_to_team' as any, {
            p_tournament_id: tournamentId,
            p_team_id: teamId,
            p_tournament_player_ids: tournamentPlayerIds,
          });

          if (error) throw error;

          const updated = Array.isArray(data) ? data[0]?.updated_count ?? 0 : 0;

          return {
            success: true,
            data: { updated },
            error: null,
          };
        } catch (error) {
          console.error('Error assigning players to team:', error);
          return {
            success: false,
            data: null,
            error: error as PostgrestError | Error,
          };
        }
      }

      async removePlayersFromTeam(
        tournamentId: string,
        tournamentPlayerIds: string[]
      ): Promise<AdminOperationResult<{ updated: number }>> {
        if (!tournamentPlayerIds?.length) {
          return { success: true, data: { updated: 0 }, error: null };
        }

        try {
          const { data, error } = await this.supabase.rpc('remove_tournament_players_from_team' as any, {
            p_tournament_id: tournamentId,
            p_tournament_player_ids: tournamentPlayerIds,
          });

          if (error) throw error;

          const updated = Array.isArray(data) ? data[0]?.updated_count ?? 0 : 0;

          return {
            success: true,
            data: { updated },
            error: null,
          };
        } catch (error) {
          console.error('Error removing players from team:', error);
          return {
            success: false,
            data: null,
            error: error as PostgrestError | Error,
          };
        }
      }

      /**
       * Get rounds for a tournament
       */
      async getTournamentRounds(tournamentId: string): Promise<AdminOperationResult<SharedTournamentRound[]>> {
        try {
          const { data, error } = await this.supabase
            .from('tournament_rounds')
            .select(`
              *,
              tournament:tournament_id (*)
            `)
            .eq('tournament_id', tournamentId);
    
          if (error) throw error;
    
          return {
            data: (data as SharedTournamentRound[]) || [],
            error: null,
            success: true
          };
        } catch (error) {
          console.error(`Error fetching rounds for tournament ${tournamentId}:`, error);
          return {
            data: null,
            error: error as PostgrestError | Error,
            success: false
          };
        }
      }
    
      /**
       * Get tournament players with their stats
       */
      async getTournamentPlayers(tournamentId: string): Promise<AdminOperationResult<SharedTournamentPlayer[]>> {
        try {
          const { data, error } = await this.supabase
            .from('tournament_players')
            .select(`
              *,
              player:players (*),
              team:team_id (*)
            `)
            .eq('tournament_id', tournamentId)
            .order('position', { ascending: true });
    
          if (error) throw error;

          return {
            // team:team_id(*) embeds via a specific column, so it's unambiguous
            // at runtime; supabase-js just can't infer the alias embed once
            // tournament_players has multiple FKs to tournament_teams, widening
            // `team` to SelectQueryError. Cast through unknown — the runtime
            // shape does match SharedTournamentPlayer[].
            data: (data as unknown as SharedTournamentPlayer[]) || [],
            error: null,
            success: true
          };
        } catch (error) {
          console.error(`Error fetching players for tournament ${tournamentId}:`, error);
          return {
            data: null,
            error: error as PostgrestError | Error,
            success: false
          };
        }
      }

      async addPlayerToTournament(
        tournamentId: string,
        playerId: string,
        options?: { teamId?: string | null; indexOverride?: number | null; position?: number | null; isActive?: boolean }
      ): Promise<AdminOperationResult<SharedTournamentPlayer>> {
        try {
          const { data, error } = await this.supabase.rpc('add_player_to_tournament' as any, {
            p_tournament_id: tournamentId,
            p_player_id: playerId,
            p_team_id: options?.teamId ?? null,
            p_index_override: options?.indexOverride ?? null,
            p_position: options?.position ?? null,
            p_is_active: options?.isActive ?? true,
          });

          if (error) throw error;

          return {
            success: true,
            data: data as SharedTournamentPlayer,
            error: null,
          };
        } catch (error) {
          console.error('Error adding player to tournament:', error);
          return {
            success: false,
            data: null,
            error: error as PostgrestError | Error,
          };
        }
      }

      async updateTournamentPlayer(
        tournamentPlayerId: string,
        tournamentId: string,
        input: { teamId?: string | null; indexOverride?: number | null; position?: number | null; isActive?: boolean; teeId?: string | null; ghostForTeamId?: string | null }
      ): Promise<AdminOperationResult<SharedTournamentPlayer>> {
        try {
          const { data, error } = await this.supabase.rpc('update_tournament_player_details' as any, {
            p_tournament_player_id: tournamentPlayerId,
            p_tournament_id: tournamentId,
            p_team_id: typeof input.teamId === 'undefined' ? null : input.teamId,
            p_index_override: typeof input.indexOverride === 'undefined' ? null : input.indexOverride,
            p_position: typeof input.position === 'undefined' ? null : input.position,
            p_is_active: typeof input.isActive === 'undefined' ? null : input.isActive,
            p_tee_id: typeof input.teeId === 'undefined' ? null : input.teeId,
            p_ghost_for_team_id: typeof input.ghostForTeamId === 'undefined' ? null : input.ghostForTeamId,
          });

          if (error) throw error;

          return {
            success: true,
            data: data as SharedTournamentPlayer,
            error: null,
          };
        } catch (error) {
          console.error('Error updating tournament player:', error);
          return {
            success: false,
            data: null,
            error: error as PostgrestError | Error,
          };
        }
      }

      async removePlayersFromTournament(
        tournamentId: string,
        tournamentPlayerIds: string[]
      ): Promise<AdminOperationResult<{ deleted: number }>> {
        if (!tournamentPlayerIds?.length) {
          return { success: true, data: { deleted: 0 }, error: null };
        }

        try {
          const { data, error } = await this.supabase.rpc('remove_players_from_tournament' as any, {
            p_tournament_id: tournamentId,
            p_tournament_player_ids: tournamentPlayerIds,
          });

          if (error) throw error;

          const deleted = Array.isArray(data) ? data[0]?.deleted_count ?? 0 : 0;

          return {
            success: true,
            data: { deleted },
            error: null,
          };
        } catch (error) {
          console.error('Error removing players from tournament:', error);
          return {
            success: false,
            data: null,
            error: error as PostgrestError | Error,
          };
        }
      }

  async importSeasonTeams(
    tournamentId: string
  ): Promise<AdminOperationResult<{ teams_imported: number; players_imported: number }>> {
    try {
      const { data, error } = await this.supabase.rpc('import_season_teams_to_tournament' as any, {
        p_tournament_id: tournamentId,
      });

      if (error) throw error;

      const result = (data as { teams_imported: number; players_imported: number }) ?? { teams_imported: 0, players_imported: 0 };

      return {
        success: true,
        data: result,
        error: null,
      };
    } catch (error) {
      console.error('Error importing season teams:', error);
      return {
        success: false,
        data: null,
        error: error as PostgrestError | Error,
      };
    }
  }

  async createTournament(input: CreateTournamentInput): Promise<AdminOperationResult<SharedTournament>> {
    try {
      const payload: Record<string, any> = {
        p_name: input.name,
        p_season_id: input.season_id,
        p_start_date: input.start_date,
        p_end_date: input.end_date,
        p_scoring_type: input.scoring_type,
        p_status: input.status ?? 'scheduled',
        p_description: input.description ?? null,
        p_team_size: input.team_size ?? null,
        p_course_id: input.course_id ?? null,
        p_is_registration_open: input.is_registration_open ?? false,
        p_max_participants: input.max_participants ?? null,
        p_entry_fee: input.entry_fee ?? null,
        p_registration_deadline: input.registration_deadline ?? null,
        p_format_category: input.format_category ?? ('individual' as TournamentFormatCategory),
        p_format_subtype: input.format_subtype ?? ('stroke_play' as TournamentFormatSubtype),
      };

      const { data, error } = await (this.supabase as unknown as SupabaseClient<any>).rpc('create_tournament', payload);

      if (error) throw error;

      const createdTournament = (data as SharedTournament) || null;
      if (!createdTournament) {
        throw new Error('Tournament creation RPC returned no data');
      }

      if (input.exclude_from_index === true) {
        const { error: excludeError } = await (this.supabase as unknown as SupabaseClient<any>).rpc(
          'set_tournament_exclude_from_index',
          {
            p_tournament_id: createdTournament.id,
            p_exclude: true,
          }
        );

        if (excludeError) {
          throw excludeError;
        }
      }

      await this.handleOptionalConfigUpserts(createdTournament.id, input);

      return {
        success: true,
        data: createdTournament,
        error: null,
      };
    } catch (error) {
      console.error('Error creating tournament:', error);
      return {
        success: false,
        data: null,
        error: error as PostgrestError | Error,
      };
    }
  }

  async deleteTournamentSessionMatch(matchId: string): Promise<AdminOperationResult<{ deleted: number }>> {
    try {
      const { error, count } = await this.supabase
        .from('tournament_session_matches')
        .delete({ count: 'exact' })
        .eq('id', matchId);

      if (error) throw error;

      return {
        success: true,
        data: { deleted: count ?? 0 },
        error: null,
      };
    } catch (error) {
      console.error('Error deleting tournament session match:', error);
      return {
        success: false,
        data: null,
        error: error as PostgrestError | Error,
      };
    }
  }

  async upsertTournamentTeamConfig(
    tournamentId: string,
    config: UpsertTournamentTeamConfigInput
  ): Promise<AdminOperationResult<TournamentTeamConfig>> {
    try {
      const { data, error } = await this.supabase.rpc('upsert_tournament_team_config' as any, {
        p_tournament_id: tournamentId,
        p_team_size: config.team_size,
        p_total_teams: config.total_teams ?? 2,
        p_roster_type: config.roster_type ?? 'fixed',
        p_points_rule: config.points_rule ?? {},
        p_allow_substitutions: config.allow_substitutions ?? false,
        p_notes: config.notes ?? null,
        p_total_points_available: config.total_points_available ?? null,
        p_default_points_to_win: config.default_points_to_win ?? null,
        p_defending_champion_advantage: config.defending_champion_advantage ?? 0,
        p_last_champion: config.last_champion ?? null,
      });

      if (error) throw error;

      return {
        success: true,
        data: (data as TournamentTeamConfig | null) ?? null,
        error: null,
      };
    } catch (error) {
      console.error('Error upserting tournament team config:', error);
      return {
        success: false,
        data: null,
        error: error as PostgrestError | Error,
      };
    }
  }

  async upsertTournamentIndividualConfig(
    tournamentId: string,
    config: UpsertTournamentIndividualConfigInput
  ): Promise<AdminOperationResult<TournamentIndividualConfig>> {
    try {
      const { data, error } = await this.supabase.rpc('upsert_tournament_individual_config' as any, {
        p_tournament_id: tournamentId,
        p_tee_time_interval_minutes: config.tee_time_interval_minutes ?? null,
        p_cut_line: config.cut_line ?? null,
        p_handicap_adjustment_rule: config.handicap_adjustment_rule ?? null,
        p_notes: config.notes ?? null,
        p_hole_count: config.hole_count ?? null,
        p_nine_hole_selection: config.nine_hole_selection ?? null,
        p_max_handicap: config.max_handicap ?? null,
        p_scramble_percentages: config.scramble_percentages ?? null,
      });

      if (error) throw error;

      return {
        success: true,
        data: (data as TournamentIndividualConfig | null) ?? null,
        error: null,
      };
    } catch (error) {
      console.error('Error upserting tournament individual config:', error);
      return {
        success: false,
        data: null,
        error: error as PostgrestError | Error,
      };
    }
  }

  async upsertTournamentDay(
    tournamentId: string,
    day: UpsertTournamentDayInput
  ): Promise<AdminOperationResult<TournamentDaySchedule>> {
    try {
      const { data, error } = await this.supabase.rpc('upsert_tournament_day_with_sessions' as any, {
        p_tournament_id: tournamentId,
        p_day_number: day.day_number,
        p_date: day.date,
        p_course_id: day.course_id ?? null,
        p_sessions: day.sessions ?? [],
      });

      if (error) throw error;

      return {
        success: true,
        data: this.deserializeScheduleRow(data),
        error: null,
      };
    } catch (error) {
      console.error('Error upserting tournament day:', error);
      return {
        success: false,
        data: null,
        error: error as PostgrestError | Error,
      };
    }
  }

  async getTournamentSchedule(tournamentId: string): Promise<AdminOperationResult<TournamentDaySchedule[]>> {
    try {
      const { data, error } = await this.supabase.rpc('get_tournament_days_with_sessions' as any, {
        p_tournament_id: tournamentId,
      });

      if (error) throw error;

      const schedule = ((data as any[]) || []).map((row) => this.deserializeScheduleRow(row));

      return {
        success: true,
        data: schedule,
        error: null,
      };
    } catch (error) {
      console.error('Error fetching tournament schedule:', error);
      return {
        success: false,
        data: null,
        error: error as PostgrestError | Error,
      };
    }
  }

  async getTournamentFormatConfig(
    tournamentId: string
  ): Promise<AdminOperationResult<{ team_config?: TournamentTeamConfig | null; individual_config?: TournamentIndividualConfig | null }>> {
    try {
      const { data, error } = await this.supabase.rpc('get_tournament_format_config' as any, {
        p_tournament_id: tournamentId,
      });

      if (error) throw error;

      const row = (data as { team_config: TournamentTeamConfig | null; individual_config: TournamentIndividualConfig | null }[])?.[0];

      return {
        success: true,
        data: row || { team_config: null, individual_config: null },
        error: null,
      };
    } catch (error) {
      console.error('Error fetching tournament format config:', error);
      return {
        success: false,
        data: null,
        error: error as PostgrestError | Error,
      };
    }
  }

  private async handleOptionalConfigUpserts(tournamentId: string, input: CreateTournamentInput): Promise<void> {
    if (input.team_config) {
      const teamResult = await this.upsertTournamentTeamConfig(tournamentId, input.team_config);
      if (!teamResult.success) {
        throw teamResult.error ?? new Error('Failed to upsert team config');
      }
    }

    if (input.individual_config) {
      const individualResult = await this.upsertTournamentIndividualConfig(tournamentId, input.individual_config);
      if (!individualResult.success) {
        throw individualResult.error ?? new Error('Failed to upsert individual config');
      }
    }

    if (input.schedule?.length) {
      for (const day of input.schedule) {
        const dayResult = await this.upsertTournamentDay(tournamentId, day);
        if (!dayResult.success) {
          throw dayResult.error ?? new Error('Failed to upsert tournament day');
        }
      }
    }
  }

  private deserializeScheduleRow(row: any): TournamentDaySchedule {
    const sessions: TournamentSession[] = (row?.sessions as TournamentSession[] | undefined)?.map((session) => ({
      id: session.id,
      tournament_day_id: session.tournament_day_id,
      session_number: session.session_number,
      name: session.name,
      match_format: session.match_format,
      is_team_format: session.is_team_format,
      max_matches: session.max_matches ?? null,
      points_per_match: session.points_per_match,
      created_at: session.created_at,
      updated_at: session.updated_at,
    })) || [];

    return {
      id: row.day_id,
      tournament_id: row.tournament_id,
      day_number: row.day_number,
      date: row.date,
      course_id: row.course_id ?? null,
      course_name: row.course_name ?? null,
      sessions_count: sessions.length,
      created_at: row.created_at,
      updated_at: row.updated_at,
      sessions,
    };
  }

  /**
   * Cascade delete a tournament and all related data
   */
  async deleteTournament(tournamentId: string): Promise<AdminOperationResult<{ deleted: boolean }>> {
    try {
      const { error } = await (this.supabase as SupabaseClient<any>).rpc('delete_tournament_cascade', {
        p_tournament_id: tournamentId,
      });

      if (error) throw error;

      return {
        success: true,
        data: { deleted: true },
        error: null,
      };
    } catch (error) {
      console.error('Error deleting tournament:', error);
      return {
        success: false,
        data: null,
        error: error as PostgrestError | Error,
      };
    }
  }
}
