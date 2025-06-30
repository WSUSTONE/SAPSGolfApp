import { SupabaseClient, PostgrestError } from '@supabase/supabase-js';
import { Database } from '../../types/supabase';
import { AdminOperationResult } from '../../types/admin';
import { TeamMatch, UpcomingMatch } from '../../types/match';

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
                  date, week_number, home_team_score, away_team_score, status, created_at, updated_at,
                  home_team:home_team_id(id, name, season_id),
                  away_team:away_team_id(id, name, season_id),
                  course:course_id(id, name)
                `)
                .eq('season_id', seasonId)
                .order('week_number', { ascending: true })
                .order('date', { ascending: true });

            if (error) throw error;

            // Cast data as any to help with type conversion
            const matchData = data as any[];

            // Convert to proper structure for TeamMatch[]
            const matches: UpcomingMatch[] = matchData?.map(match => ({
                id: match.id,
                match_id: match.id, // Ensure match_id is set
                season_id: match.season_id,
                course_id: match.course_id,
                course_name: match.course?.name || '',
                date: match.date,
                week_number: match.week_number,
                status: match.status,
                tee_time: match.tee_time || '', // Provide default value for tee_time
                tee_id: match.tee_id,
                player_id: match.player_id,
                player_name: match.player_name || '',
                player_index: match.player_index || 0,
                opponent_index: match.opponent_index || 0,
                player_hcp: match.player_handicap || 0,
                opponent_hcp: match.opponent_handicap || 0,
                position: match.position || 0,
                team_id: match.team_id,
                opponent_team_id: match.opponent_team_id,
                player_points: 0,
                opponent_points: 0,
                player_gross_score: 0,
                player_net_score: 0,
                opponent_gross_score: 0,
                opponent_net_score: 0,
                team_name: match.team_name || '',
                opponent_team_name: match.opponent_team_name || '',
                opponent_id: match.opponent_id,
                opponent_name: match.opponent_name || '',
                nine_played: match.nine_played,
                created_at: match.created_at,
                updated_at: match.updated_at
            })) || [];

            return { 
                success: true, 
                data: matches,
                error: null 
            };
        } catch (error) {
            console.error('Error getting matches by season:', error);
            return { success: false, error: error as Error, data: [] };
        }
    }

    /**
     * Saves matches to the database
     * @param matches Array of match objects
     * @returns Result of the database operation
     */
    async saveMatchesToDatabase(matches: UpcomingMatch[]): Promise<AdminOperationResult<TeamMatch[]>> {
        try {
            // Transform TeamMatch to database format
            const matchesToInsert = matches.map(match => ({
                season_id: match.season_id,
                course_id: match.course_id,
                date: match.date,
                week_number: match.week_number,
                status: match.status,
                tee_time: match.tee_time || null,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            }));

            const { data, error } = await this.supabase
                .from('matches')
                .insert(matchesToInsert as any[])
                .select('*');

            if (error) {
                console.error('Error saving matches:', error);
                return {
                    success: false,
                    data: [],
                    error: new Error(`Failed to save matches: ${error.message}`)
                };
            }


            // Map the saved data back to TeamMatch format with team names
            const savedMatches: UpcomingMatch[] = (data || []).map((dbMatch, index) => ({
                ...matches[index],
                id: dbMatch.id,
                match_id: dbMatch.id,
                course_name: matches[index]?.course_name || '',
                created_at: dbMatch.created_at || new Date().toISOString(),
                updated_at: dbMatch.updated_at || new Date().toISOString()
            }));

            return {
                success: true,
                data: savedMatches,
                error: null
            };
        } catch (error) {
            console.error('Error in saveMatchesToDatabase:', error);
            throw error;
        }
    }

    /**
     * Deletes all matches for a season
     * @param seasonId The ID of the season
     * @returns Result of the delete operation
     */
    async deleteMatchesForSeason(seasonId: string): Promise<AdminOperationResult<null>> {
        try {
            const { error } = await this.supabase
                .from('matches')
                .delete()
                .eq('season_id', seasonId);

            if (error) throw error;
            
            return {
                success: true,
                data: null,
                error: null
            };
        } catch (error) {
            console.error(`Error deleting matches for season ${seasonId}:`, error);
            return {
                success: false,
                data: null,
                error: error as PostgrestError | Error
            };
        }
    }
}