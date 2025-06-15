import { TeamMatch } from '../../types';
import { MatchStatus } from '../../types/match'; //
import { SupabaseClient, PostgrestError } from '@supabase/supabase-js';
import { Database } from '../../types/supabase';
import { AdminOperationResult } from '../../types/admin';

/**
 * AdminService provides methods for admin operations
 * using database views and functions for optimal performance
 */
/**
 * Interface for data needed to create a player_matches record.
 */
export interface PlayerMatchInput {
  match_id: string;
  player_id: string;
  team_id: string;
  opponent_id: string;
  position: number;
  nine_played: 'front' | 'back'; // Or string, depending on how it's stored
}


export class MatchService {
    private supabase: SupabaseClient<Database>;
    constructor(supabaseClient: SupabaseClient<Database>) {
        this.supabase = supabaseClient;
    }


     /**
       * Get all matches for a season using match_details_view
       */
      async getMatchesBySeason(seasonId: string): Promise<AdminOperationResult<TeamMatch[]>> {
        if (!seasonId) return { success: false, error: new Error('No season ID provided'), data: [] };
        
        try {
          // Instead of using the view which is causing issues, go directly to the main query
          const { data, error } = await this.supabase
            .from('matches')
            .select(`
              id, season_id, home_team_id, away_team_id, course_id,
              date, week_number, home_team_score, away_team_score, status, tee_time, created_at, updated_at,
              home_team:home_team_id(id, name),
              away_team:away_team_id(id, name),
              course:course_id(id, name)
            `)
            .eq('season_id', seasonId)
            .order('week_number', { ascending: true })
            .order('date', { ascending: true });
          
          if (error) throw error;
    
          // Cast data as any to help with type conversion
          const matchData = data as any[];
          
          // Convert to proper structure for TeamMatch[]
          const mappedData = matchData?.map(match => {
            return {
              id: match.id,
              season_id: match.season_id,
              home_team_id: match.home_team_id,
              away_team_id: match.away_team_id,
              course_id: match.course_id,
              date: match.date,
              week_number: match.week_number,
              home_team_score: match.home_team_score,
              away_team_score: match.away_team_score,
              status: match.status,
              tee_time: match.tee_time,
              created_at: match.created_at,
              updated_at: match.updated_at,
              // Format the related objects correctly
              home_team: match.home_team ? match.home_team : null,
              away_team: match.away_team ? match.away_team : null,
              course_details: match.course ? match.course : null,
              // Additional fields might be required by TeamMatch
              course: match.course?.name || ''
            } as TeamMatch;
          }) || [];
    
          return {
            data: mappedData,
            error: null,
            success: true
          };
        } catch (error) {
          console.error('Error getting matches by season:', error);
          return {
            success: false,
            error: error as Error,
            data: []
          };
        }
      }
    
      
        /**
         * Saves matches to the database
         * @param matches Array of match objects
         * @returns Result of the database operation
         */
        async saveMatchesToDatabase(matches: TeamMatch[]) {
          const { data, error } = await this.supabase
            .from('matches')
            .insert(matches)
            .select();
          
          if (error) {
            console.error('Error creating matches:', error);
            throw error;
          }
          
          return data;
        }
      /**
        * Delete matches for a season
        * (Schedule generation will be handled directly by the component)
        */
       async deleteMatchesForSeason(seasonId: string): Promise<AdminOperationResult<null>> {
         try {
           // Delete existing matches for this season
           const { error: deleteError } = await this.supabase
             .from('matches')
             .delete()
             .eq('season_id', seasonId);
           
           if (deleteError) throw deleteError;
           
           return {
             data: null,
             error: null,
             success: true
           };
         } catch (error) {
           console.error(`Error deleting matches for season ${seasonId}:`, error);
           return {
             data: null,
             error: error as PostgrestError | Error,
             success: false
           };
         }
       } 
}