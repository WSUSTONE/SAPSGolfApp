import { SupabaseClient } from '@supabase/supabase-js';
import { DashboardService, MatchesService, TeamService, ServiceFactory } from '@saps-golf/shared';
import { CacheService } from './cacheService';
import NetInfo from '@react-native-community/netinfo';

/**
 * Standard response format for all service methods
 */
export interface ServiceResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  warning?: string;
  isFromCache?: boolean;
}

/**
 * Mobile-optimized service class that adds caching and offline support
 * to the shared services. This follows the same service pattern as the
 * other optimized services in the SAPS Golf App.
 */
export class MobileService {
  private supabase: SupabaseClient;
  private serviceFactory: ServiceFactory;
  private dashboardService: DashboardService;
  private matchesService: MatchesService;
  private teamService: TeamService;
  
  /**
   * Cache duration constants (in milliseconds)
   */
  private static readonly CACHE_DURATIONS = {
    DASHBOARD: 5 * 60 * 1000, // 5 minutes
    MATCHES: 10 * 60 * 1000,  // 10 minutes
    LEADERBOARD: 15 * 60 * 1000, // 15 minutes
    PLAYER_INFO: 30 * 60 * 1000, // 30 minutes
  };
  
  constructor(supabaseClient: SupabaseClient) {
    this.supabase = supabaseClient;
    // Use ServiceFactory for service management
    this.serviceFactory = ServiceFactory.create(supabaseClient);
    this.dashboardService = this.serviceFactory.getDashboardService();
    this.matchesService = this.serviceFactory.getMatchesService();
    this.teamService = this.serviceFactory.getTeamService();
  }
  
  /**
   * Check if the device is currently connected to the internet
   * @returns Promise resolving to boolean indicating connectivity
   */
  private async isConnected(): Promise<boolean> {
    const netInfo = await NetInfo.fetch();
    return netInfo.isConnected === true;
  }
  
  /**
   * Get player dashboard data with caching and offline support
   * @param playerId The player ID
   * @returns ServiceResponse with dashboard data
   */
  async getPlayerDashboardData(playerId: string): Promise<ServiceResponse<any>> {
    const cacheKey = `dashboard_${playerId}`;
    const isConnected = await this.isConnected();
    
    // Try cache first if offline
    if (!isConnected) {
      const cachedData = await CacheService.get(cacheKey);
      if (cachedData) {
        return { 
          success: true, 
          data: cachedData,
          isFromCache: true,
          warning: 'Offline mode: showing cached data'
        };
      }
      return { 
        success: false, 
        error: 'No internet connection and no cached data available'
      };
    }
    
    // Fetch fresh data if online
    try {
      const result = await this.dashboardService.getPlayerDashboardData({ id: playerId });
      
      // Cache successful results
      await CacheService.set(cacheKey, result, MobileService.CACHE_DURATIONS.DASHBOARD);
      
      return { 
        success: true, 
        data: result
      };
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      
      // Fall back to cache on error
      const cachedData = await CacheService.get(cacheKey);
      if (cachedData) {
        return { 
          success: true, 
          data: cachedData,
          isFromCache: true,
          warning: 'Showing cached data due to network error'
        };
      }
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error fetching dashboard data'
      };
    }
  }
  
  /**
   * Get match details with caching and offline support
   * @param matchId The match ID
   * @returns ServiceResponse with match details
   */
  async getMatchDetails(matchId: string): Promise<ServiceResponse<any>> {
    const cacheKey = `match_${matchId}`;
    const isConnected = await this.isConnected();
    
    if (!isConnected) {
      const cachedData = await CacheService.get(cacheKey);
      if (cachedData) {
        return { 
          success: true, 
          data: cachedData,
          isFromCache: true,
          warning: 'Offline mode: showing cached data'
        };
      }
      return { 
        success: false, 
        error: 'No internet connection and no cached data available'
      };
    }
    
    try {
      // Use the appropriate method for getting match details
      // Assuming the service has a method to get a match by ID
      const { data, error } = await this.supabase
        .from('matches')
        .select('*, home_team:home_team_id(*), away_team:away_team_id(*), course:course_id(*)')
        .eq('id', matchId)
        .single();
        
      if (error) throw error;
      const result = data;
      
      // Cache successful results
      await CacheService.set(cacheKey, result, MobileService.CACHE_DURATIONS.MATCHES);
      
      return { 
        success: true, 
        data: result
      };
    } catch (error) {
      console.error('Error fetching match details:', error);
      
      // Fall back to cache on error
      const cachedData = await CacheService.get(cacheKey);
      if (cachedData) {
        return { 
          success: true, 
          data: cachedData,
          isFromCache: true,
          warning: 'Showing cached data due to network error'
        };
      }
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error fetching match details'
      };
    }
  }
  
  /**
   * Get player upcoming matches with caching and offline support
   * @param playerId The player ID
   * @returns ServiceResponse with upcoming matches
   */
  async getPlayerUpcomingMatches(playerId: string): Promise<ServiceResponse<any>> {
    const cacheKey = `upcoming_matches_${playerId}`;
    
    return this.getCachedOrFreshData(
      cacheKey,
      () => this.matchesService.getPlayerUpcomingMatches(playerId),
      MobileService.CACHE_DURATIONS.MATCHES
    );
  }
  
  /**
   * Get player completed matches with caching and offline support
   * @param playerId The player ID
   * @returns ServiceResponse with completed matches
   */
  async getPlayerCompletedMatches(playerId: string): Promise<ServiceResponse<any>> {
    const cacheKey = `completed_matches_${playerId}`;
    
    return this.getCachedOrFreshData(
      cacheKey,
      () => this.matchesService.getPlayerCompletedMatches(playerId),
      MobileService.CACHE_DURATIONS.MATCHES
    );
  }
  
  /**
   * Get leaderboard data with caching and offline support
   * @param seasonId Optional season ID
   * @returns ServiceResponse with leaderboard data
   */
  async getLeaderboardData(seasonId?: string): Promise<ServiceResponse<any>> {
    const cacheKey = `leaderboard${seasonId ? '_' + seasonId : ''}`;
    
    return this.getCachedOrFreshData(
      cacheKey,
      async () => {
        // Direct query to get leaderboard data since getLeaderboardData might not exist
        const { data, error } = await this.supabase
          .from('leaderboard_view')
          .select('*')
          .eq(seasonId ? 'season_id' : 'is_current_season', seasonId || true);
          
        if (error) throw error;
        return data;
      },
      MobileService.CACHE_DURATIONS.LEADERBOARD
    );
  }
  
  /**
   * Generic method to get data with caching and offline support
   * @param cacheKey The cache key
   * @param fetchFn Function to fetch fresh data
   * @param cacheDuration How long to cache the data (milliseconds)
   * @returns ServiceResponse with data
   */
  private async getCachedOrFreshData<T>(
    cacheKey: string,
    fetchFn: () => Promise<T>,
    cacheDuration: number
  ): Promise<ServiceResponse<T>> {
    const isConnected = await this.isConnected();
    
    // Try cache first if offline
    if (!isConnected) {
      const cachedData = await CacheService.get<T>(cacheKey);
      if (cachedData) {
        return { 
          success: true, 
          data: cachedData,
          isFromCache: true,
          warning: 'Offline mode: showing cached data'
        };
      }
      return { 
        success: false, 
        error: 'No internet connection and no cached data available'
      };
    }
    
    // Fetch fresh data if online
    try {
      const result = await fetchFn();
      
      // Cache successful results
      await CacheService.set(cacheKey, result, cacheDuration);
      
      return { 
        success: true, 
        data: result
      };
    } catch (error) {
      console.error(`Error fetching data for key ${cacheKey}:`, error);
      
      // Fall back to cache on error
      const cachedData = await CacheService.get<T>(cacheKey);
      if (cachedData) {
        return { 
          success: true, 
          data: cachedData,
          isFromCache: true,
          warning: 'Showing cached data due to network error'
        };
      }
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error fetching data'
      };
    }
  }
  
  /**
   * Clear all cached data
   */
  async clearCache(): Promise<void> {
    await CacheService.clearAll();
  }
  
  /**
   * Get scorecard data with caching and offline support
   * @param matchId Match ID to fetch scorecard for
   * @returns ServiceResponse with scorecard data
   */
  async getScorecardData(matchId: string): Promise<ServiceResponse<any>> {
    const cacheKey = `scorecard_${matchId}`;
    const isConnected = await this.isConnected();
    
    if (!isConnected) {
      const cachedData = await CacheService.get(cacheKey);
      if (cachedData) {
        return { 
          success: true, 
          data: cachedData,
          isFromCache: true,
          warning: 'Offline mode: showing cached data'
        };
      }
      return { 
        success: false, 
        error: 'No internet connection and no cached data available'
      };
    }
    
    try {
      // Get match details first
      const { data: matchData, error: matchError } = await this.supabase
        .from('matches')
        .select('*, course:course_id(*)')
        .eq('id', matchId)
        .single();
      
      if (matchError) throw matchError;
      
      // Get players in this match
      const { data: playersData, error: playersError } = await this.supabase
        .from('player_matches')
        .select('*, player:player_id(*)')
        .eq('match_id', matchId);
        
      if (playersError) throw playersError;
      
      // Get existing scorecard if any
      const { data: scorecardData, error: scorecardError } = await this.supabase
        .from('hole_scores')
        .select('*')
        .eq('match_id', matchId);
        
      if (scorecardError) throw scorecardError;
      
      // Get tees information for this match
      const { data: teesData, error: teesError } = await this.supabase
        .from('tees')
        .select('*')
        .eq('course_id', matchData.course_id);
        
      if (teesError) throw teesError;
      
      // Build a comprehensive result object
      const result = {
        match: matchData,
        course: matchData.course,
        players: playersData.map(pm => pm.player),
        scorecard: scorecardData || [],
        tees: teesData || []
      };
      
      // Cache successful results
      await CacheService.set(cacheKey, result, MobileService.CACHE_DURATIONS.MATCHES);
      
      return { 
        success: true, 
        data: result
      };
    } catch (error) {
      console.error('Error fetching scorecard data:', error);
      
      // Fall back to cache on error
      const cachedData = await CacheService.get(cacheKey);
      if (cachedData) {
        return { 
          success: true, 
          data: cachedData,
          isFromCache: true,
          warning: 'Showing cached data due to network error'
        };
      }
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error fetching scorecard data'
      };
    }
  }
  
  /**
   * Submit scorecard data
   * @param matchId Match ID
   * @param scorecardData Scorecard data to submit
   * @returns ServiceResponse indicating success/failure
   */
  async submitScorecardData(matchId: string, scorecardData: any): Promise<ServiceResponse<any>> {
    const isConnected = await this.isConnected();
    
    if (!isConnected) {
      return { 
        success: false, 
        error: 'No internet connection available. Cannot submit scores while offline.'
      };
    }
    
    try {
      // First clear any existing scores for this match
      const { error: deleteError } = await this.supabase
        .from('hole_scores')
        .delete()
        .eq('match_id', matchId);
        
      if (deleteError) throw deleteError;
      
      // Then insert the new scores
      const { error: insertError } = await this.supabase
        .from('hole_scores')
        .insert(scorecardData.map((score: any) => ({
          ...score,
          match_id: matchId
        })));
        
      if (insertError) throw insertError;
      
      // Update the match status to complete
      const { error: updateError } = await this.supabase
        .from('matches')
        .update({ status: 'complete' })
        .eq('id', matchId);
        
      if (updateError) throw updateError;
      
      // Clear the cache for this match
      await CacheService.clear(`scorecard_${matchId}`);
      await CacheService.clear(`match_${matchId}`);
      
      // Also clear any cached match lists for the related players
      // This ensures the match lists show updated status
      if (scorecardData.length > 0 && scorecardData[0].player_id) {
        await CacheService.clear(`completed_matches_${scorecardData[0].player_id}`);
        await CacheService.clear(`upcoming_matches_${scorecardData[0].player_id}`);
      }
      
      return { 
        success: true
      };
    } catch (error) {
      console.error('Error submitting scorecard data:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error submitting scorecard data'
      };
    }
  }
}
