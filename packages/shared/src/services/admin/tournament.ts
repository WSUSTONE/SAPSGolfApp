import { SupabaseClient, PostgrestError } from "@supabase/supabase-js";
import { Database } from "../../types/supabase";
import { AdminOperationResult } from "../../types/admin";
import { TournamentRepository } from "../tournamentRepository";
import { ServiceFactory } from "../serviceFactory";

import {
    Tournament as SharedTournament,
    TournamentPlayer as SharedTournamentPlayer,
    TournamentTeam as SharedTournamentTeam,
    TournamentRound as SharedTournamentRound,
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
    
      /**
       * Get teams participating in a tournament
       */
      async getTournamentTeams(tournamentId: string): Promise<AdminOperationResult<SharedTournamentTeam[]>> {
        try {
          const { data, error } = await this.supabase.rpc('get_tournament_teams_with_players', {
            p_tournament_id: tournamentId,
          });
    
          if (error) throw error;
    
          return {
            data: (data as unknown as SharedTournamentTeam[]) || [],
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
              player:player_id (*),
              team:team_id (*)
            `)
            .eq('tournament_id', tournamentId)
            .order('position', { ascending: true });
    
          if (error) throw error;
    
          return {
            data: (data as SharedTournamentPlayer[]) || [],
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
}
