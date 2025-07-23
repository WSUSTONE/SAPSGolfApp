import { useCallback, useEffect, useState } from 'react';
import { MobileService, ServiceResponse } from '../services/mobileServices';
import { supabaseClient } from '../services/supabaseClient';
import { Team, TeamMatch, ServiceFactory } from '@saps-golf/shared';

/**
 * Hook for easy access to services in any component
 * Provides shared instances using ServiceFactory pattern
 */
let serviceFactoryInstance: ServiceFactory | null = null;
let mobileServiceInstance: MobileService | null = null;

/**
 * Get or create a singleton instance of the ServiceFactory
 * @returns ServiceFactory instance
 */
export function getServiceFactory(): ServiceFactory {
  if (!serviceFactoryInstance) {
    serviceFactoryInstance = ServiceFactory.create(supabaseClient);
  }
  return serviceFactoryInstance;
}

/**
 * Get or create a singleton instance of the MobileService
 * @returns MobileService instance
 */
export function getMobileService(): MobileService {
  if (!mobileServiceInstance) {
    mobileServiceInstance = new MobileService(supabaseClient);
  }
  return mobileServiceInstance;
}

/**
 * Hook to access ServiceFactory in components
 * @returns ServiceFactory instance
 */
export function useServiceFactory() {
  return getServiceFactory();
}

/**
 * Hook to use dashboard data with automatic loading state management
 * @param playerId Player ID to fetch dashboard data for
 * @returns Object with loading state, data, error and refresh function
 */
export function useDashboardData(playerId: string | undefined) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isFromCache, setIsFromCache] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  
  const fetchData = async (id?: string) => {
    if (!id) {
      setLoading(false);
      setError('No player ID provided');
      return;
    }
    
    setLoading(true);
    try {
      const mobileService = getMobileService();
      const response: ServiceResponse<any> = await mobileService.getPlayerDashboardData(id);
      
      if (response.success && response.data) {
        setData(response.data);
        setIsFromCache(!!response.isFromCache);
        setWarning(response.warning || null);
        setError(null);
      } else {
        setError(response.error || 'Failed to load dashboard data');
        setData(null);
      }
    } catch (err) {
      console.error('Error in useDashboardData:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
      setData(null);
    } finally {
      setLoading(false);
    }
  };
  
  // Load data when playerId changes
  useEffect(() => {
    fetchData(playerId);
  }, [playerId]);
  
  // Provide a refresh function to reload data
  const refresh = () => fetchData(playerId);
  
  return {
    loading,
    data,
    error,
    isFromCache,
    warning,
    refresh
  };
}

/**
 * Hook to use match details from a cached source
 * @param matchId Match ID to fetch details for
 * @returns Object with loading, error, match details, and refresh function
 */
export function useMatchDetails(matchId: string | undefined) {
  const [loading, setLoading] = useState(true);
  const [match, setMatch] = useState<any | null>(null);
  const [homeTeam, setHomeTeam] = useState<any | null>(null);
  const [awayTeam, setAwayTeam] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isFromCache, setIsFromCache] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  
  const fetchData = useCallback(async (id?: string) => {
    if (!id) {
      setLoading(false);
      setError('No match ID provided');
      return;
    }
    
    setLoading(true);
    try {
      const mobileService = getMobileService();
      const response: ServiceResponse<any> = await mobileService.getMatchDetails(id);
      
      if (response.success && response.data) {
        setMatch(response.data.match);
        setHomeTeam(response.data.homeTeam);
        setAwayTeam(response.data.awayTeam);
        setIsFromCache(!!response.isFromCache);
        setWarning(response.warning || null);
        setError(null);
      } else {
        setError(response.error || 'Failed to load match details');
        setMatch(null);
        setHomeTeam(null);
        setAwayTeam(null);
      }
    } catch (err) {
      console.error('Error in useMatchDetails:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
      setMatch(null);
      setHomeTeam(null);
      setAwayTeam(null);
    } finally {
      setLoading(false);
    }
  }, []);
  
  // Load data when matchId changes
  useEffect(() => {
    fetchData(matchId);
  }, [matchId, fetchData]);
  
  // Provide a refresh function to reload data
  const refresh = useCallback(() => fetchData(matchId), [fetchData, matchId]);
  
  return {
    loading,
    match,
    homeTeam,
    awayTeam,
    error,
    isFromCache,
    warning,
    refresh
  };
}

/**
 * Hook for scorecard data and functionality
 * @param matchId Match ID to fetch scorecard for
 * @returns Object with loading, error, scorecard details, and submit function
 */
export function useScorecard(matchId: string | undefined) {
  const [loading, setLoading] = useState(true);
  const [scorecard, setScorecard] = useState<any | null>(null);
  const [course, setCourse] = useState<any | null>(null);
  const [players, setPlayers] = useState<any[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isFromCache, setIsFromCache] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  
  const fetchData = useCallback(async (id?: string) => {
    if (!id) {
      setLoading(false);
      setError('No match ID provided');
      return;
    }
    
    setLoading(true);
    try {
      const mobileService = getMobileService();
      const response: ServiceResponse<any> = await mobileService.getScorecardData(id);
      
      if (response.success && response.data) {
        setScorecard(response.data.scorecard);
        setCourse(response.data.course);
        setPlayers(response.data.players);
        setIsFromCache(!!response.isFromCache);
        setWarning(response.warning || null);
        setError(null);
      } else {
        setError(response.error || 'Failed to load scorecard data');
        setScorecard(null);
        setCourse(null);
        setPlayers(null);
      }
    } catch (err) {
      console.error('Error in useScorecard:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
      setScorecard(null);
      setCourse(null);
      setPlayers(null);
    } finally {
      setLoading(false);
    }
  }, []);
  
  // Submit scorecard data
  const submitScorecard = useCallback(async (scorecardData: any) => {
    if (!matchId) {
      setError('No match ID provided');
      return { success: false, error: 'No match ID provided' };
    }
    
    setSubmitting(true);
    try {
      const mobileService = getMobileService();
      const response = await mobileService.submitScorecardData(matchId, scorecardData);
      
      if (response.success) {
        // Update local data
        await fetchData(matchId);
        return { success: true };
      } else {
        setError(response.error || 'Failed to submit scorecard');
        return { success: false, error: response.error || 'Failed to submit scorecard' };
      }
    } catch (err) {
      console.error('Error submitting scorecard:', err);
      const errorMsg = err instanceof Error ? err.message : 'Unknown error';
      setError(errorMsg);
      return { success: false, error: errorMsg };
    } finally {
      setSubmitting(false);
    }
  }, [matchId, fetchData]);
  
  // Load data when matchId changes
  useEffect(() => {
    fetchData(matchId);
  }, [matchId, fetchData]);
  
  // Provide a refresh function to reload data
  const refresh = useCallback(() => fetchData(matchId), [fetchData, matchId]);
  
  return {
    loading,
    scorecard,
    course,
    players,
    error,
    isFromCache,
    warning,
    submitting,
    refresh,
    submitScorecard
  };
}

/**
 * Hook to use upcoming matches with automatic loading state management
 * @param playerId Player ID to fetch upcoming matches for
 * @returns Object with loading state, matches data, error and refresh function
 */
/**
 * Hook to use upcoming matches data with automatic loading state management
 * @param playerId Player ID to fetch upcoming matches for
 * @returns Object with loading state, matches data, error and refresh function
 */
export function useUpcomingMatches(playerId: string | undefined) {
  const [loading, setLoading] = useState(true);
  const [matches, setMatches] = useState<TeamMatch[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isFromCache, setIsFromCache] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  
  const fetchData = useCallback(async (id?: string) => {
    if (!id) {
      setLoading(false);
      setError('No player ID provided');
      return;
    }
    
    setLoading(true);
    try {
      const mobileService = getMobileService();
      const response: ServiceResponse<TeamMatch[]> = await mobileService.getPlayerUpcomingMatches(id);
      
      if (response.success && response.data) {
        setMatches(response.data);
        setIsFromCache(!!response.isFromCache);
        setWarning(response.warning || null);
        setError(null);
      } else {
        setError(response.error || 'Failed to load upcoming matches');
        setMatches(null);
      }
    } catch (err) {
      console.error('Error in useUpcomingMatches:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
      setMatches(null);
    } finally {
      setLoading(false);
    }
  }, []);
  
  // Load data when playerId changes
  useEffect(() => {
    fetchData(playerId);
  }, [playerId, fetchData]);
  
  // Provide a refresh function to reload data
  const refresh = useCallback(() => fetchData(playerId), [fetchData, playerId]);
  
  return {
    loading,
    matches,
    error,
    isFromCache,
    warning,
    refresh
  };
}

/**
 * Hook to use completed matches data with automatic loading state management
 * @param playerId Player ID to fetch completed matches for
 * @returns Object with loading state, matches data, error and refresh function
 */
export function useCompletedMatches(playerId: string | undefined) {
  const [loading, setLoading] = useState(true);
  const [matches, setMatches] = useState<any[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isFromCache, setIsFromCache] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  
  const fetchData = useCallback(async (id?: string) => {
    if (!id) {
      setLoading(false);
      setError('No player ID provided');
      return;
    }
    
    setLoading(true);
    try {
      const mobileService = getMobileService();
      const response: ServiceResponse<any[]> = await mobileService.getPlayerCompletedMatches(id);
      
      if (response.success && response.data) {
        setMatches(response.data);
        setIsFromCache(!!response.isFromCache);
        setWarning(response.warning || null);
        setError(null);
      } else {
        setError(response.error || 'Failed to load completed matches');
        setMatches(null);
      }
    } catch (err) {
      console.error('Error in useCompletedMatches:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
      setMatches(null);
    } finally {
      setLoading(false);
    }
  }, []);
  
  // Load data when playerId changes
  useEffect(() => {
    fetchData(playerId);
  }, [playerId, fetchData]);
  
  // Provide a refresh function to reload data
  const refresh = useCallback(() => fetchData(playerId), [fetchData, playerId]);
  
  return {
    loading,
    matches,
    error,
    isFromCache,
    warning,
    refresh
  };
}

/**
 * Hook to use player team data with automatic loading state management
 * @param playerId Player ID to fetch team data for
 * @returns Object with loading state, team data, error and refresh function
 */
export function usePlayerTeam(playerId: string | undefined) {
  const [loading, setLoading] = useState(true);
  const [team, setTeam] = useState<Team | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isFromCache, setIsFromCache] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  
  const fetchData = useCallback(async (id?: string) => {
    if (!id) {
      setLoading(false);
      setError('No player ID provided');
      return;
    }
    
    setLoading(true);
    try {
      const mobileService = getMobileService();
      // Get dashboard data since it contains team info
      const response: ServiceResponse<any> = await mobileService.getPlayerDashboardData(id);
      
      if (response.success && response.data && response.data.teamInfo) {
        // Transform to Team interface
        const teamData: Team = {
          id: response.data.teamInfo.team_id,
          name: response.data.teamInfo.team_name,
          season_id: response.data.teamInfo.season_id || '',
          // Add other required Team fields here
        };
        
        setTeam(teamData);
        setIsFromCache(!!response.isFromCache);
        setWarning(response.warning || null);
        setError(null);
      } else {
        setError(response.error || 'Failed to load team data');
        setTeam(null);
      }
    } catch (err) {
      console.error('Error in usePlayerTeam:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
      setTeam(null);
    } finally {
      setLoading(false);
    }
  }, []);
  
  // Load data when playerId changes
  useEffect(() => {
    fetchData(playerId);
  }, [playerId, fetchData]);
  
  // Provide a refresh function to reload data
  const refresh = useCallback(() => fetchData(playerId), [fetchData, playerId]);
  
  return {
    loading,
    team,
    error,
    isFromCache,
    warning,
    refresh
  };
}

/**
 * Hook to use leaderboard data with automatic loading state management
 * @param seasonId Optional season ID to fetch leaderboard for
 * @returns Object with loading state, leaderboard data, error and refresh function
 */
export function useLeaderboard(seasonId?: string) {
  const [loading, setLoading] = useState(true);
  const [leaderboard, setLeaderboard] = useState<any[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isFromCache, setIsFromCache] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  
  const fetchData = useCallback(async (id?: string) => {
    setLoading(true);
    try {
      const mobileService = getMobileService();
      const response: ServiceResponse<any[]> = await mobileService.getLeaderboardData(id);
      
      if (response.success && response.data) {
        setLeaderboard(response.data);
        setIsFromCache(!!response.isFromCache);
        setWarning(response.warning || null);
        setError(null);
      } else {
        setError(response.error || 'Failed to load leaderboard data');
        setLeaderboard(null);
      }
    } catch (err) {
      console.error('Error in useLeaderboard:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
      setLeaderboard(null);
    } finally {
      setLoading(false);
    }
  }, []);
  
  // Load data when seasonId changes
  useEffect(() => {
    fetchData(seasonId);
  }, [seasonId, fetchData]);
  
  // Provide a refresh function to reload data
  const refresh = useCallback(() => fetchData(seasonId), [fetchData, seasonId]);
  
  return {
    loading,
    leaderboard,
    error,
    isFromCache,
    warning,
    refresh
  };
}

/**
 * Hook to use combined match page data (upcoming + completed matches)
 * @param playerId Player ID to fetch match data for
 * @returns Object with loading states and match data for both upcoming and completed matches
 */
export function usePlayerMatches(playerId: string | undefined) {
  const upcoming = useUpcomingMatches(playerId);
  const completed = useCompletedMatches(playerId);
  
  const refreshAll = useCallback(() => {
    upcoming.refresh();
    completed.refresh();
  }, [upcoming, completed]);
  
  return {
    upcomingMatches: upcoming.matches,
    completedMatches: completed.matches,
    loadingUpcoming: upcoming.loading,
    loadingCompleted: completed.loading,
    errorUpcoming: upcoming.error,
    errorCompleted: completed.error,
    isUpcomingFromCache: upcoming.isFromCache,
    isCompletedFromCache: completed.isFromCache,
    warningUpcoming: upcoming.warning,
    warningCompleted: completed.warning,
    loading: upcoming.loading || completed.loading,
    refreshAll,
    refreshUpcoming: upcoming.refresh,
    refreshCompleted: completed.refresh
  };
}
