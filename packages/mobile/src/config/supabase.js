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
        if (match.player_id) {
          const playerId = match.player_id;
          const playerName = match.player_name || match.name || 'Unknown Player';
          
          if (!playerStats.has(playerId)) {
            const totalPlayers = playerMatches.length;
            const teamCount = match.team_count || 1;
            const positionBucket = Math.min(
              Math.ceil(playerId / (totalPlayers / teamCount)),
              teamCount
            );
            playerStats.set(playerId, {
              player_id: playerId,
              player_name: playerName,
              team_id: match.team_id || null,
              team_name: match.team_name || null,
              player_handicap: match.player_handicap || 0,
              team_position: match.position || 0,
              position_bucket: positionBucket,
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
  
  getDraftService() {
    // Mobile draft service using direct RPC calls
    return {
      async getActiveSeasonDraft() {
        try {
          // First get the active season
          const { data: seasons, error: seasonError } = await supabase
            .from('seasons')
            .select('id')
            .eq('is_active', true)
            .limit(1);
          
          if (seasonError) throw seasonError;
          if (!seasons || seasons.length === 0) {
            return { success: false, error: 'No active season found' };
          }
          
          const activeSeasonId = seasons[0].id;
          
          // Then get the draft for that season
          const { data: drafts, error: draftError } = await supabase
            .from('drafts')
            .select('*')
            .eq('season_id', activeSeasonId)
            .limit(1);
          
          if (draftError) throw draftError;
          
          const draft = drafts && drafts.length > 0 ? drafts[0] : null;
          
          return { 
            success: true, 
            data: {
              draft,
              season: { id: activeSeasonId },
              playerInDraft: !!draft,
              isPlayersTurn: false // We'll determine this in getDraftState
            }
          };
        } catch (error) {
          console.error('Error getting active season draft:', error);
          return { success: false, error: error.message };
        }
      },

      async getDraftState(draftId) {
        try {
          // Try RPC function first
          const { data: rpcData, error: rpcError } = await supabase.rpc('get_draft_state', {
            p_draft_id: draftId
          });
          
          if (rpcError) {
            console.log('RPC get_draft_state failed, using fallback');
            return await this.getDraftStateFallback(draftId);
          }
          
          if (rpcData?.success) {
            return { success: true, data: rpcData };
          } else {
            console.log('RPC returned unsuccessful result, using fallback');
            return await this.getDraftStateFallback(draftId);
          }
        } catch (error) {
          console.error('Error getting draft state:', error);
          return await this.getDraftStateFallback(draftId);
        }
      },

      // Fallback method using direct queries
      async getDraftStateFallback(draftId) {
        try {
          // Get draft info
          const { data: draft, error: draftError } = await supabase
            .from('drafts')
            .select('*')
            .eq('id', draftId)
            .single();
          
          if (draftError) throw draftError;
          
          // Get teams for this draft's season
          const { data: teams, error: teamsError } = await supabase
            .from('teams')
            .select('id, name, created_at')
            .eq('season_id', draft.season_id)
            .order('created_at', { ascending: true });
          
          if (teamsError) throw teamsError;
          
          // Get all draft picks (both assigned and unassigned)
          const { data: allPicks, error: picksError } = await supabase
            .from('draft_picks')
            .select(`
              id,
              team_id,
              player_id,
              round_number,
              pick_number,
              position_bucket,
              picked_at,
              picked_by,
              players!inner(name, index)
            `)
            .eq('draft_id', draftId)
            .order('position_bucket', { ascending: true })
            .order('players(index)', { ascending: true });
          
          if (picksError) throw picksError;
          // Separate assigned picks from available players
          const assignedPicks = allPicks?.filter(pick => pick.team_id !== null) || [];
          const availablePlayers = allPicks?.filter(pick => pick.team_id === null) || [];
          
          // Organize assigned picks by team
          const teamsWithPicks = teams.map(team => ({
            id: team.id,
            name: team.name,
            picks: assignedPicks
              .filter(pick => pick.team_id === team.id)
              .map(pick => ({
                ...pick,
                player_name: pick.players?.name || null
              }))
          }));
          
          // Determine current team
          let currentTeam;
          if (draft.status === 'in_progress' && teams) {
            const sortedTeams = [...teams].sort((a, b) => 
              new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
            );
    
            if (draft.snake_direction === 'forward') {
              currentTeam = sortedTeams[draft.current_pick_index];
            } else {
              currentTeam = sortedTeams.reverse()[draft.current_pick_index];
            }
          }
          
          // Format available players for the UI
          const formattedAvailablePlayers = availablePlayers.map(pick => ({
            player_id: pick.player_id,
            player_name: pick.players?.name || 'Unknown',
            player_index: pick.players?.index || 0,
            player_position: pick.position_bucket,
            position_bucket: pick.position_bucket
          }));
          
          const draftState = {
            draft,
            teams: teamsWithPicks,
            available_players: formattedAvailablePlayers,
            current_team: currentTeam ? {
              id: currentTeam.id,
              name: currentTeam.name
            } : undefined
          };
          
          return { success: true, data: draftState };
        } catch (error) {
          console.error('Error in fallback draft state:', error);
          return { success: false, error: error.message };
        }
      },

      // Initialize draft - populate draft_picks table with all players
      async initializeDraft(seasonId, teamCount, draftDate) {
        try {
          const { data, error } = await supabase.rpc('initialize_draft', {
            p_season_id: seasonId,
            p_team_count: teamCount,
            p_draft_date: draftDate || null
          });
          
          if (error) throw error;
          
          return { success: true, data };
        } catch (error) {
          console.error('Error initializing draft:', error);
          return { success: false, error: error.message };
        }
      },

      async getAvailableDraftPlayers(draftId, teamId = null) {
        try {
          // Get all available players (no team filtering in RPC)
          const { data, error } = await supabase.rpc('get_available_draft_players', {
            p_draft_id: draftId
          });
          
          if (error) throw error;
          
          let availablePlayers = data || [];
          
          // If teamId provided, filter out position buckets this team already has
          if (teamId) {
            // Get the team's existing picks to see which position buckets are taken
            const { data: teamPicks, error: picksError } = await supabase
              .from('draft_picks')
              .select('position_bucket')
              .eq('draft_id', draftId)
              .eq('team_id', teamId)
              .not('position_bucket', 'is', null);
            
            if (picksError) {
              console.warn('Error getting team picks for filtering:', picksError);
            } else {
              const takenPositions = teamPicks.map(pick => pick.position_bucket);
              
              // Filter out players from position buckets the team already has
              availablePlayers = availablePlayers.filter(player => 
                !takenPositions.includes(player.player_position || player.position_bucket)
              );
            }
          }
          
          return { success: true, data: availablePlayers };
        } catch (error) {
          console.error('Error getting available draft players:', error);
          return { success: false, error: error.message };
        }
      },

      async makeDraftPick(draftId, teamId, playerId, pickedBy) {
        try {
          // Use the new make_draft_pick RPC function
          const { data, error } = await supabase.rpc('make_draft_pick', {
            p_draft_id: draftId,
            p_team_id: teamId,
            p_player_id: playerId,
            p_picked_by: pickedBy === 'null' || pickedBy === null ? null : pickedBy
          });
          
          if (error) throw error;
          
          if (!data?.success) {
            throw new Error(data?.error || 'Draft pick failed');
          }
          
          return { success: true, data: data };
        } catch (error) {
          console.error('Error making draft pick:', error);
          return { success: false, error: error.message };
        }
      },

      // Diagnostic function to debug draft player issues
      async diagnoseDraftPlayers(draftId) {
        try {
          console.log('🔍 Diagnosing draft player issues for draft:', draftId);
          
          // Get draft info
          const { data: draft, error: draftError } = await supabase
            .from('drafts')
            .select('*')
            .eq('id', draftId)
            .single();
          
          if (draftError) throw draftError;
          console.log('📊 Draft info:', draft);
          
          // Get all players in the season
          const { data: allPlayers, error: playersError } = await supabase
            .from('players')
            .select('id, name, index, active')
            .eq('active', true);
          
          if (playersError) throw playersError;
          console.log('👥 Total active players:', allPlayers?.length);
          
          // Get all draft picks
          const { data: draftPicks, error: picksError } = await supabase
            .from('draft_picks')
            .select('player_id, team_id, round_number')
            .eq('draft_id', draftId);
          
          if (picksError) throw picksError;
          console.log('🎯 Draft picks made:', draftPicks?.length);
          
          // Get team assignments
          const { data: teamPlayers, error: teamError } = await supabase
            .from('team_players')
            .select('player_id, team_id')
            .eq('season_id', draft.season_id);
          
          if (teamError) throw teamError;
          console.log('🏆 Team assignments:', teamPlayers?.length);
          
          // Find unassigned players
          const draftedPlayerIds = new Set(draftPicks?.map(p => p.player_id) || []);
          const teamPlayerIds = new Set(teamPlayers?.map(p => p.player_id) || []);
          
          const unassignedPlayers = allPlayers?.filter(player => 
            !draftedPlayerIds.has(player.id) && !teamPlayerIds.has(player.id)
          ) || [];
          
          console.log('🔍 Diagnostic Results:');
          console.log('  - Total active players:', allPlayers?.length);
          console.log('  - Players drafted:', draftedPlayerIds.size);
          console.log('  - Players in teams:', teamPlayerIds.size);
          console.log('  - Unassigned players:', unassignedPlayers.length);
          
          if (unassignedPlayers.length > 0) {
            console.log('🚨 Unassigned players found:');
            unassignedPlayers.forEach(player => {
              console.log(`  - ${player.name} (ID: ${player.id}, Index: ${player.index})`);
            });
          }
          
          return { 
            success: true, 
            data: {
              totalPlayers: allPlayers?.length || 0,
              draftedPlayers: draftedPlayerIds.size,
              teamPlayers: teamPlayerIds.size,
              unassignedPlayers: unassignedPlayers.length,
              unassignedPlayersList: unassignedPlayers
            }
          };
        } catch (error) {
          console.error('Error diagnosing draft players:', error);
          return { success: false, error: error.message };
        }
      }
    };
  },
};

export default supabase;
