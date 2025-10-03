import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

// Supabase configuration with correct fallback values
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://sqqpnlotyyootgdjzqkz.supabase.co';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxcXBubG90eXlvb3RnZGp6cWt6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDYyMTY3MzcsImV4cCI6MjA2MTc5MjczN30.4g4gbBqK_s4X5SwAMbhw4XAXsW5_eWFDQ7Gp7dgfshI';

// Create mobile-only Supabase client
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Mobile-only auth service using direct Supabase client calls
export const authService = {
  async signIn(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    return { data, error };
  },

  async signUp(email, password) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
    });
    return { data, error };
  },

  async signOut() {
    const { error } = await supabase.auth.signOut();
    return { error };
  },

  async getSession() {
    const { data: { session }, error } = await supabase.auth.getSession();
    return { session, error };
  },

  onAuthStateChange(callback) {
    return supabase.auth.onAuthStateChange(callback);
  },
};

// Mobile-only handicap service using RPC calls
export const handicapService = {
  async getPlayerHandicapCard(playerId) {
    try {
      const { data, error } = await supabase.rpc('get_player_handicap_card', {
        p_player_id: playerId,
      });
      if (error) {
        console.error('Error fetching handicap card via RPC:', error);
        return { data: [], error };
      }
      return { data: data || [], error: null };
    } catch (error) {
      console.error('Handicap service error:', error);
      return { data: [], error };
    }
  },
};

// Mobile-only player service using direct RPC calls
export const playerService = {
  async getPlayerByUserId(userId) {
    const { data, error } = await supabase
      .from('players')
      .select('*')
      .eq('id', userId)
      .single();
    return { data, error };
  },

  async updatePlayer(playerId, updates) {
    const { data, error } = await supabase
      .from('players')
      .update(updates)
      .eq('id', playerId)
      .select()
      .single();
    return { data, error };
  },
};

// Mobile-only dashboard service using direct RPC calls
export const dashboardService = {
  async getPlayerDashboardData(authUser) {
    try {
      // Get player data
      const { data: player, error: playerError } = await supabase
        .from('players')
        .select('*')
        .eq('id', authUser.id)
        .single();
      
      if (playerError) {
        console.error('Error loading player:', playerError);
        return { player: null, error: playerError };
      }

      return { player, error: null };
    } catch (error) {
      console.error('Dashboard service error:', error);
      return { player: null, error };
    }
  },
};

// Mobile-only matches service using proper RPC calls
export const matchesService = {
  async getPlayerMatchesByPlayerId(playerId) {
    try {
      // Use the proper RPC function to get all player matches
      // Get all statuses to retrieve complete match history
      const { data, error } = await supabase
        .rpc('get_player_matches_by_status', {
          p_player_id: playerId,
          p_statuses: ['scheduled', 'in_progress', 'completed', 'upcoming']
        });
      
      if (error) {
        console.error('Error loading player matches via RPC:', error);
        return [];
      }

      // Sort by date descending (most recent first)
      const sortedMatches = (data || []).sort((a, b) => {
        const dateA = new Date(a.date || a.match_date);
        const dateB = new Date(b.date || b.match_date);
        return dateB - dateA;
      });

      return sortedMatches;
    } catch (error) {
      console.error('Matches RPC service error:', error);
      return [];
    }
  },
};

// Mobile-only leaderboard service using direct RPC calls
export const leaderboardService = {
  async getPlayerLeaderboard(seasonId = null) {
    try {
      console.log('Fetching player leaderboard data from player_matches_extended (matching web app approach)...');
      
      // Use the same approach as the web app: fetch from player_matches_extended
      const { data: playerMatches, error } = await supabase
        .from('player_matches_extended')
        .select('*');

      if (error) {
        console.error('Error fetching player matches for leaderboard:', error);
        return [];
      }
      
      if (!playerMatches || playerMatches.length === 0) {
        console.log('No player match data found for leaderboard');
        return [];
      }

      console.log(`Found ${playerMatches.length} player match records for leaderboard`);

      // Group data by player and calculate statistics (same as web app)
      const playerStats = new Map();

      // Process each player match record
      playerMatches.forEach((match) => {
        // Process the main player
        if (match.player_id) {
          const playerId = match.player_id;
          const playerName = match.player_name || match.name || 'Unknown Player';
          
          if (!playerStats.has(playerId)) {
            playerStats.set(playerId, {
              player_id: playerId,
              player_name: playerName,
              team_id: match.team_id || null,
              team_name: match.team_name || null,
              player_handicap: match.player_handicap || 0,
              team_position: match.position || 0,
              matches_played: 0,
              matches_completed: 0,
              total_points: 0,
              gross_scores: [],
              net_scores: []
            });
          }
          
          const stats = playerStats.get(playerId);
          stats.matches_played++;
          
          // Only include completed matches in statistics
          const matchStatus = match.status || 'in_progress';
          if (matchStatus === 'completed') {
            stats.matches_completed++;
            stats.total_points += match.points || 0;
            
            if (match.gross_score && match.gross_score > 0) {
              stats.gross_scores.push(match.gross_score);
            }
            
            if (match.net_score && match.net_score > 0) {
              stats.net_scores.push(match.net_score);
            }
          }
        }
      });

      // Convert to array and calculate final statistics
      const leaderboardData = Array.from(playerStats.values())
        .map((stats) => ({
          ...stats,
          average_gross_score: stats.gross_scores.length > 0 
            ? (stats.gross_scores.reduce((a, b) => a + b, 0) / stats.gross_scores.length).toFixed(1)
            : null,
          average_net_score: stats.net_scores.length > 0
            ? (stats.net_scores.reduce((a, b) => a + b, 0) / stats.net_scores.length).toFixed(1) 
            : null,
          average_score: stats.gross_scores.length > 0 
            ? (stats.gross_scores.reduce((a, b) => a + b, 0) / stats.gross_scores.length).toFixed(1)
            : null
        }))
        .sort((a, b) => b.total_points - a.total_points) // Sort by points descending
        .map((player, index) => ({
          ...player,
          rank: index + 1 // Add rank based on sorted position
        }));

      console.log('Calculated leaderboard data (first 3 players):', leaderboardData.slice(0, 3));
      
      return leaderboardData;
    } catch (error) {
      console.error('Leaderboard calculation service error:', error);
      return [];
    }
  },

  async getLeaderboard() {
    try {
      // Return full leaderboard array with ranks so AuthContext can use .find()
      const leaderboard = await this.getPlayerLeaderboard();
      return leaderboard;
    } catch (error) {
      console.error('Player leaderboard service error:', error);
      return [];
    }
  },

  async getCurrentSeason() {
    try {
      const { data, error } = await supabase
        .from('seasons')
        .select('*')
        .eq('is_active', true)
        .limit(1);

      if (error) {
        console.error('Error fetching current season:', error);
        return null;
      }

      // Return the first active season if any exist, otherwise null
      return data && data.length > 0 ? data[0] : null;
    } catch (error) {
      console.error('Current season service error:', error);
      return null;
    }
  },
};

// Mobile-only historical data service using direct queries
export const historicalDataService = {
  async getSeasons() {
    try {
      const { data, error } = await supabase
        .from('seasons')
        .select('*')
        .order('start_date', { ascending: false });

      if (error) {
        console.error('Error fetching seasons:', error);
        return [];
      }

      return data || [];
    } catch (error) {
      console.error('Historical data service error:', error);
      return [];
    }
  },

  async getHistoricalPlayerLeaderboard(seasonId) {
    try {
      console.log('Fetching historical player leaderboard for season:', seasonId);
      
      // Get player season recaps for the specified season
      const { data: playerRecaps, error } = await supabase
        .from('player_season_recap')
        .select('*')
        .eq('season_id', seasonId)
        .order('total_points', { ascending: false });

      if (error) {
        console.error('Error fetching historical player data:', error);
        return [];
      }

      if (!playerRecaps || playerRecaps.length === 0) {
        console.log('No historical player data found for season:', seasonId);
        return [];
      }

      // Convert to format expected by leaderboard component
      const leaderboardData = playerRecaps.map((recap, index) => ({
        player_id: recap.player_id,
        player_name: recap.player_name,
        team_id: recap.team_id,
        team_name: recap.team_name,
        team_position: recap.position,
        player_handicap: recap.player_handicap || 0,
        matches_played: recap.matches_played,
        total_points: recap.total_points,
        average_gross_score: recap.avg_gross,
        average_net_score: null, // Not stored in recap
        average_score: recap.avg_gross,
        rank: index + 1
      }));

      console.log('Converted historical leaderboard data:', leaderboardData.length, 'players');
      return leaderboardData;
    } catch (error) {
      console.error('Historical leaderboard service error:', error);
      return [];
    }
  }
};

// Service factory with all required services
export const serviceFactory = {
  getPlayerService() {
    return playerService;
  },
  
  getDashboardService() {
    return dashboardService;
  },
  
  getMatchesService() {
    return matchesService;
  },
  
  getLeaderboardService() {
    return leaderboardService;
  },
  
  getHandicapService() {
    return handicapService;
  },

  getHistoricalDataService() {
    return historicalDataService;
  },
};

export default supabase;
