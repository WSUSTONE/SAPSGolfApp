import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

// Supabase configuration with correct fallback values
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://sqqpnlotyyootgdjzqkz.supabase.co';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxcXBubG90eXlvb3RnZGp6cWt6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDYyMTY3MzcsImV4cCI6MjA2MTc5MjczN30.4g4gbBqK_s4X5SwAMbhw4XAXsW5_eWFDQ7Gp7dgfshI';
const DOCUMENTS_BUCKET = 'documents';
const webAppBaseUrl = (process.env.EXPO_PUBLIC_WEB_URL || 'https://saps.wsustone.com').replace(/\/$/, '');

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
    const normalizedEmail = email.trim().toLowerCase();
    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: {
        emailRedirectTo: `${webAppBaseUrl}/player-setup`,
      },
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

// Mobile-only documents service for official PDFs
const deserializeDocumentMetadata = (row) => {
  if (!row) return null;
  return {
    id: row.id,
    storagePath: row.storage_path,
    docType: row.doc_type,
    version: row.version,
    title: row.title,
    uploadedAt: row.uploaded_at ? new Date(row.uploaded_at) : null,
  };
};

export const documentsService = {
  async fetchLatestDocument(docType) {
    try {
      const { data, error } = await supabase.rpc('get_latest_document', {
        p_doc_type: docType,
      });

      if (error) {
        console.error('Documents service failed to fetch metadata:', error);
        return null;
      }

      const row = Array.isArray(data) ? data[0] : data;
      return deserializeDocumentMetadata(row);
    } catch (err) {
      console.error('Documents service error:', err);
      return null;
    }
  },

  async fetchLatestDocuments(docTypes = []) {
    const results = await Promise.all(docTypes.map((type) => this.fetchLatestDocument(type)));
    const map = {};
    docTypes.forEach((type, index) => {
      map[type] = results[index];
    });
    return map;
  },

  async createSignedUrl(storagePath, expiresIn = 60 * 60) {
    if (!storagePath) return null;
    const { data, error } = await supabase.storage
      .from(DOCUMENTS_BUCKET)
      .createSignedUrl(storagePath, expiresIn);

    if (error || !data?.signedUrl) {
      console.error('Documents service failed to create signed URL:', error);
      return null;
    }

    return data.signedUrl;
  },

  async downloadBlob(storagePath) {
    if (!storagePath) return null;
    const { data, error } = await supabase.storage
      .from(DOCUMENTS_BUCKET)
      .download(storagePath);

    if (error || !data) {
      console.error('Documents service failed to download blob:', error);
      return null;
    }

    return data;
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
      console.error('Error in getPlayerFromAuth:', error);
      return { player: null, error };
    }
  }
};

// Mobile-only matches service using RLS functions
export const matchesService = {
  normalizeMatchPerspective(match) {
    // Return raw DB order with row orientation metadata for score saving
    return {
      ...match,
      row_player_id: match?.player_id ?? null,
      row_opponent_id: match?.opponent_id ?? null,
    };
  },

  async getPlayerMatches(playerId) {
    try {
      // Use RLS function to get player matches with separate tee IDs
      const { data: matches, error } = await supabase
        .rpc('get_player_matches_by_id', { p_player_id: playerId });

      if (error) {
        console.error('Error fetching player matches via RLS:', error);
        return [];
      }

      if (!matches || matches.length === 0) {
        return [];
      }

      const normalizedMatches = matches
        .map((match) => this.normalizeMatchPerspective(match))
        .map((match) => ({
          ...match,
          status:
            match.status ??
            match.match_status ??
            match.player_match_status ??
            match.match_state ??
            null,
        }));

      // The RLS function already returns data with player_tee_id and opponent_tee_id
      // Sort by most recent first
      const sortedMatches = normalizedMatches.sort((a, b) => {
        const dateA = new Date(a.created_at || a.updated_at);
        const dateB = new Date(b.created_at || b.updated_at);
        return dateB - dateA;
      });

      return sortedMatches;
    } catch (error) {
      console.error('Matches RPC service error:', error);
      return [];
    }
  },

  // Alias for compatibility with AuthContext
  async getPlayerMatchesByPlayerId(playerId) {
    return await this.getPlayerMatches(playerId);
  },

  async getPlayerMatchesByWeek(seasonId, weekNumber) {
    try {
      const { data, error } = await supabase.rpc('get_player_matches_by_week', {
        p_season_id: seasonId,
        p_week_number: weekNumber,
      });
      if (error) {
        console.error('Error loading weekly scores:', error);
        return { success: false, error: error.message };
      }
      return { success: true, data: data || [] };
    } catch (error) {
      console.error('Error in getPlayerMatchesByWeek:', error);
      return { success: false, error: 'Failed to load player matches' };
    }
  },

  async updateMatchStatus(matchId, status) {
    try {
      const { data, error } = await supabase
        .rpc('update_match_status', {
          p_match_id: matchId,
          p_status: status,
        });

      if (error) {
        console.error('Error updating match status:', error);
        return null;
      }
      return data;
    } catch (error) {
      console.error('updateMatchStatus error:', error);
      return null;
    }
  },

  async getMatchDetails(matchId) {
    try {
      // Use RLS function to get all player matches for a specific match
      const { data: playerMatches, error } = await supabase
        .rpc('get_player_matches_for_match', { p_match_id: matchId });

      if (error) {
        console.error('Error fetching match details via RLS:', error);
        return { matchDetails: null, error };
      }

      if (!playerMatches || playerMatches.length === 0) {
        return { matchDetails: null, error: null };
      }

      // The RLS function returns data with separate tee IDs already
      return {
        matchDetails: {
          match_id: matchId,
          player_matches: playerMatches,
          // Additional match info is included in the RLS function response
          course_name: playerMatches[0]?.course_name,
          date: playerMatches[0]?.date,
          status: playerMatches[0]?.status
        },
        error: null
      };
    } catch (error) {
      console.error('Match details RPC service error:', error);
      return { matchDetails: null, error };
    }
  },
};

// Mobile-only leaderboard service using RLS functions
export const leaderboardService = {
  async getPlayerLeaderboard(seasonId = null) {
    try {
      // Since get_all_player_matches_with_details doesn't exist, 
      // we'll get all active players and then fetch their matches individually
      return await this.getLeaderboardViaIndividualQueries();

    } catch (error) {
      console.error('Unexpected error in getPlayerLeaderboard:', error);
      return [];
    }
  },

  // Method using individual player queries with available RLS functions
  async getLeaderboardViaIndividualQueries() {
    try {
      // First get all active players
      const { data: players, error: playersError } = await supabase
        .from('players')
        .select('id, name, index')
        .eq('is_active', true);

      if (playersError) {
        console.error('Error fetching players:', playersError);
        return [];
      }

      // Get matches for each player using RLS function
      const allPlayerMatches = [];
      for (const player of players || []) {
        const { data: matches, error: matchError } = await supabase
          .rpc('get_player_matches_by_id', { p_player_id: player.id });
          
        if (!matchError && matches) {
          // Add player info to each match
          matches.forEach(match => {
            match.player_name = player.name;
            match.player_handicap_index = player.index;
          });
          allPlayerMatches.push(...matches);
        }
      }

      return this.processPlayerMatchesData(allPlayerMatches);
      
    } catch (error) {
      console.error('Error in fallback leaderboard method:', error);
      return [];
    }
  },

  // Process player matches data into leaderboard format
  processPlayerMatchesData(playerMatches) {
    const playerStats = new Map();

    playerMatches.forEach((match) => {
      if (match.player_id) {
        const playerId = match.player_id;
        const playerName = match.player_name || 'Unknown Player';
        
        if (!playerStats.has(playerId)) {
          playerStats.set(playerId, {
            player_id: playerId,
            player_name: playerName,
            player_handicap: match.player_handicap_index || match.player_handicap || 0,
            matches_played: 0,
            total_points: 0,
            average_points: 0,
            average_gross_score: 0,
            average_net_score: 0,
            rank: 0,
            gross_scores: [],
            net_scores: []
          });
        }

        const stats = playerStats.get(playerId);
        stats.matches_played += 1;
        
        // Only count completed matches for statistics
        if (match.status === 'completed') {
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

    // Convert to array and calculate averages
    const result = Array.from(playerStats.values()).map(stats => ({
      ...stats,
      average_points: stats.matches_played > 0 ? stats.total_points / stats.matches_played : 0,
      average_gross_score: stats.gross_scores.length > 0 
        ? stats.gross_scores.reduce((a, b) => a + b, 0) / stats.gross_scores.length 
        : 0,
      average_net_score: stats.net_scores.length > 0
        ? stats.net_scores.reduce((a, b) => a + b, 0) / stats.net_scores.length
        : 0
    }));

    // Sort by total points and assign ranks
    result.sort((a, b) => b.total_points - a.total_points);
    result.forEach((player, index) => {
      player.rank = index + 1;
    });

    return result;
  },

  // Get current active season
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

  // Alias for getPlayerLeaderboard for compatibility
  async getLeaderboard() {
    return await this.getPlayerLeaderboard();
  },

  // Get a team's rank in the active season leaderboard (uses current half when split)
  async getTeamRank(teamId) {
    if (!teamId) return null;
    try {
      const { data: seasons } = await supabase
        .from('seasons')
        .select('id, split_week_number')
        .eq('is_active', true)
        .limit(1);
      const season = seasons?.[0];
      const seasonId = season?.id;
      const splitWeek = season?.split_week_number ?? 0;
      if (!seasonId) return null;

      const { data, error } = await supabase
        .from('team_leaderboard_view')
        .select('rank, has_split, first_half_rank, second_half_rank')
        .eq('team_id', teamId)
        .eq('season_id', seasonId)
        .maybeSingle();

      if (error || !data) return null;

      let teamRank = data.rank ?? null;

      // If season has a split, return the rank for the current half
      if (splitWeek > 0 && data.has_split) {
        const { data: maxWeekRow } = await supabase
          .from('matches')
          .select('week_number')
          .eq('season_id', seasonId)
          .eq('status', 'completed')
          .order('week_number', { ascending: false })
          .limit(1)
          .maybeSingle();
        const maxWeek = maxWeekRow?.week_number ?? 0;
        const isSecondHalf = maxWeek >= splitWeek;

        teamRank = isSecondHalf
          ? (data.second_half_rank ?? teamRank)
          : (data.first_half_rank ?? teamRank);
      }

      return teamRank;
    } catch {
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

      return leaderboardData;
    } catch (error) {
      console.error('Historical leaderboard service error:', error);
      return [];
    }
  }
};

// Mobile-only tournament service using direct Supabase queries
export const tournamentService = {
  async getTournaments() {
    try {
      const { data, error } = await supabase
        .from('tournaments')
        .select('*, season:seasons(id, name), course:courses(id, name)')
        .eq('is_test', false)
        .order('start_date', { ascending: false });
      
      if (error) {
        console.error('Error fetching tournaments:', error);
        return { data: [], error };
      }
      return { data: data || [], error: null };
    } catch (error) {
      console.error('Tournament service error:', error);
      return { data: [], error };
    }
  },

  async getTournamentById(id) {
    try {
      const { data, error } = await supabase
        .from('tournaments')
        .select('*, season:seasons(*), course:courses(*)')
        .eq('id', id)
        .single();
      
      if (error) {
        console.error('Error fetching tournament:', error);
        return { data: null, error };
      }
      return { data, error: null };
    } catch (error) {
      console.error('Tournament service error:', error);
      return { data: null, error };
    }
  },

  async getTournamentPlayers(tournamentId) {
    try {
      const { data, error } = await supabase
        .from('tournament_players')
        .select('*, player:players(*)')
        .eq('tournament_id', tournamentId)
        .eq('is_active', true);
      
      if (error) {
        console.error('Error fetching tournament players:', error);
        return { data: [], error };
      }
      return { data: data || [], error: null };
    } catch (error) {
      console.error('Tournament service error:', error);
      return { data: [], error };
    }
  },

  async getTournamentTeams(tournamentId) {
    try {
      const { data, error } = await supabase
        .from('tournament_teams')
        .select('*')
        .eq('tournament_id', tournamentId)
        .order('name');
      
      if (error) {
        console.error('Error fetching tournament teams:', error);
        return { data: [], error };
      }
      return { data: data || [], error: null };
    } catch (error) {
      console.error('Tournament service error:', error);
      return { data: [], error };
    }
  },

  async getTournamentRounds(tournamentId) {
    try {
      const { data, error } = await supabase
        .from('tournament_rounds')
        .select('*')
        .eq('tournament_id', tournamentId)
        .order('round_number');
      
      if (error) {
        console.error('Error fetching tournament rounds:', error);
        return { data: [], error };
      }
      return { data: data || [], error: null };
    } catch (error) {
      console.error('Tournament service error:', error);
      return { data: [], error };
    }
  },

  async getTournamentSchedule(tournamentId) {
    try {
      const { data, error } = await supabase
        .from('tournament_days')
        .select('*, course:courses(id, name), sessions:tournament_sessions(*, course:courses(id, name))')
        .eq('tournament_id', tournamentId)
        .order('day_number');
      
      if (error) {
        console.error('Error fetching tournament schedule:', error);
        return { data: [], error };
      }
      return { data: data || [], error: null };
    } catch (error) {
      console.error('Tournament service error:', error);
      return { data: [], error };
    }
  },

  async getSessionMatches(sessionId) {
    try {
      const { data, error } = await supabase
        .from('tournament_session_matches')
        .select('*')
        .eq('tournament_session_id', sessionId)
        .order('sequence_number');
      
      if (error) {
        console.error('Error fetching session matches:', error);
        return { data: [], error };
      }
      return { data: data || [], error: null };
    } catch (error) {
      console.error('Tournament service error:', error);
      return { data: [], error };
    }
  },

  async getSessionMatchById(matchId) {
    try {
      const { data, error } = await supabase
        .from('tournament_session_matches')
        .select('*')
        .eq('id', matchId)
        .single();
      
      if (error) {
        console.error('Error fetching session match:', error);
        return { data: null, error };
      }
      return { data, error: null };
    } catch (error) {
      console.error('Tournament service error:', error);
      return { data: null, error };
    }
  },

  async getMatchHoleScores(sessionMatchId) {
    try {
      const { data, error } = await supabase
        .from('tournament_hole_scores')
        .select('*')
        .eq('session_match_id', sessionMatchId)
        .order('hole_number');
      
      if (error) {
        console.error('Error fetching match hole scores:', error);
        return { data: [], error };
      }
      return { data: data || [], error: null };
    } catch (error) {
      console.error('Tournament service error:', error);
      return { data: [], error };
    }
  },

  async getMatchPlayerScores(sessionMatchId) {
    try {
      const { data, error } = await supabase
        .from('tournament_player_match_scores')
        .select('*')
        .eq('session_match_id', sessionMatchId);
      
      if (error) {
        console.error('Error fetching match player scores:', error);
        return { data: [], error };
      }
      return { data: data || [], error: null };
    } catch (error) {
      console.error('Tournament service error:', error);
      return { data: [], error };
    }
  },

  async getCourseHoles(courseId) {
    try {
      const { data, error } = await supabase
        .from('course_data')
        .select('*')
        .eq('course_id', courseId)
        .order('hole_number');
      
      if (error) {
        console.error('Error fetching course holes:', error);
        return { data: [], error };
      }
      
      // Deduplicate by hole_number (take first occurrence)
      const uniqueHoles = [];
      const seenHoles = new Set();
      for (const hole of data || []) {
        if (!seenHoles.has(hole.hole_number)) {
          seenHoles.add(hole.hole_number);
          uniqueHoles.push(hole);
        }
      }
      return { data: uniqueHoles, error: null };
    } catch (error) {
      console.error('Tournament service error:', error);
      return { data: [], error };
    }
  },

  // Get player's tournament registrations (for dashboard)
  async getPlayerTournaments(playerId) {
    try {
      const { data, error } = await supabase
        .from('tournament_players')
        .select(`
          *,
          tournament:tournaments(*, season:seasons(id, name), course:courses(id, name))
        `)
        .eq('player_id', playerId)
        .eq('is_active', true);
      
      if (error) {
        console.error('Error fetching player tournaments:', error);
        return { data: [], error };
      }
      return { data: data || [], error: null };
    } catch (error) {
      console.error('Tournament service error:', error);
      return { data: [], error };
    }
  },

  // Get tournaments a player is registered for that are upcoming or in progress.
  // This is the registration-level view — shown before session matches are posted.
  // Also fetches upcoming rounds with tee times for the player's team.
  async getPlayerRegisteredTournaments(playerId) {
    // Formats where the player's tee time lives on their playing group rather
    // than on tournament_round_teams. Kept in sync with the web dashboard.
    const PLAYING_GROUP_SCORING_TYPES = new Set([
      'best_3_of_4_net',
      'best_ball_2',
      'scramble_2',
      'scramble_4',
      'net',
      'gross',
      'horse_race',
    ]);
    try {
      // First get tournament registrations
      const { data, error } = await supabase
        .from('tournament_players')
        .select(`
          tournament_id,
          team_id,
          tournament:tournaments!inner(
            id, name, start_date, end_date, status, scoring_type, format_category, description, is_test, is_hidden
          )
        `)
        .eq('player_id', playerId)
        .eq('is_active', true);

      if (error) return { data: [], error };

      const upcoming = (data || [])
        .map(r => ({ ...r.tournament, team_id: r.team_id }))
        .filter(t => t && !t.is_test && !t.is_hidden && ['scheduled', 'in_progress'].includes(t.status))
        .sort((a, b) => (a.start_date || '').localeCompare(b.start_date || ''));

      // Resolve course names for a batch of rounds in one query.
      const fetchCoursesForRounds = async (rounds) => {
        const courseById = new Map();
        const courseIds = [...new Set(rounds.map(r => r.course_id).filter(Boolean))];
        if (courseIds.length === 0) return courseById;
        const { data: courseRows } = await supabase
          .from('courses')
          .select('id, name')
          .in('id', courseIds);
        for (const c of courseRows || []) courseById.set(c.id, c);
        return courseById;
      };

      // For each tournament, fetch upcoming rounds with team tee times
      for (const tournament of upcoming) {
        if (tournament.team_id) {
          try {
            // Get all round assignments for this team (matching web approach)
            const { data: roundTeamsData, error: roundTeamsError } = await supabase
              .from('tournament_round_teams')
              .select('round_id, tee_time')
              .eq('team_id', tournament.team_id);

            if (roundTeamsError) {
              console.warn('Error fetching round teams for tournament', tournament.id, roundTeamsError);
              continue;
            }

            if (!roundTeamsData || roundTeamsData.length === 0) {
              continue;
            }

            // Build map of tee times by round_id (matching web approach)
            const teeTimeByRoundId = new Map();
            const assignedRoundIds = [];
            for (const rt of roundTeamsData) {
              assignedRoundIds.push(rt.round_id);
              if (rt.tee_time) {
                teeTimeByRoundId.set(rt.round_id, rt.tee_time);
              }
            }

            // Get rounds for this tournament that are today or future
            const { data: roundsData, error: roundsError } = await supabase
              .from('tournament_rounds')
              .select('id, round_number, name, date, course_id, num_holes, status')
              .eq('tournament_id', tournament.id)
              .gte('date', new Date().toISOString().split('T')[0])
              .order('date', { ascending: true });

            if (roundsError) {
              console.warn('Error fetching rounds for tournament', tournament.id, roundsError);
              continue;
            }

            if (!roundsData || roundsData.length === 0) {
              continue;
            }

            // Every upcoming round this team has a tee time for, not just the
            // first — a two-day tournament renders a row per day.
            const teamRounds = (roundsData || []).filter(r => teeTimeByRoundId.has(r.id));

            if (teamRounds.length > 0) {
              const courseById = await fetchCoursesForRounds(teamRounds);
              tournament.upcoming_rounds = teamRounds.map(r => ({
                id: r.id,
                round_number: r.round_number,
                name: r.name,
                date: r.date,
                tee_time: teeTimeByRoundId.get(r.id) ?? null,
                course: courseById.get(r.course_id) ?? null,
                num_holes: r.num_holes,
                status: r.status,
                group_id: null,
              }));
              tournament.next_round = tournament.upcoming_rounds[0];
            }
          } catch (roundErr) {
            // Non-critical: log but don't fail the whole request
            console.warn('Error fetching round tee times:', roundErr);
          }
        }

        // Playing-group formats (scramble_4, best_ball_2, ...) keep their tee
        // times on tournament_playing_groups, reached through the player's own
        // group membership — tournament_round_teams carries no tee_time for
        // them, so the team lookup above finds nothing. Mirrors the web
        // dashboard's PlayerTournamentMatches lookup.
        if (!tournament.next_round && PLAYING_GROUP_SCORING_TYPES.has(tournament.scoring_type)) {
          try {
            const { data: groupRows, error: groupRowsError } = await supabase
              .from('tournament_playing_group_players')
              .select('group_id, tournament_playing_groups!inner(id, round_id, tee_time, tournament_id)')
              .eq('player_id', playerId)
              .eq('tournament_playing_groups.tournament_id', tournament.id);

            if (groupRowsError) {
              console.warn('Error fetching playing groups for tournament', tournament.id, groupRowsError);
              continue;
            }

            const groupTeeTimeByRoundId = new Map();
            const groupIdByRoundId = new Map();
            for (const row of groupRows || []) {
              const group = row.tournament_playing_groups;
              if (!group?.round_id) continue;
              groupIdByRoundId.set(group.round_id, row.group_id);
              if (group.tee_time) groupTeeTimeByRoundId.set(group.round_id, group.tee_time);
            }

            if (groupIdByRoundId.size === 0) continue;

            const { data: groupRounds, error: groupRoundsError } = await supabase
              .from('tournament_rounds')
              .select('id, round_number, name, date, course_id, num_holes, status')
              .eq('tournament_id', tournament.id)
              .gte('date', new Date().toISOString().split('T')[0])
              .order('date', { ascending: true })
              .order('round_number', { ascending: true });

            if (groupRoundsError) {
              console.warn('Error fetching rounds for tournament', tournament.id, groupRoundsError);
              continue;
            }

            // Every upcoming round this player has a group in, so a two-day
            // tournament shows both days rather than only the nearest.
            const playerRounds = (groupRounds || []).filter(r => groupIdByRoundId.has(r.id));
            if (playerRounds.length === 0) continue;

            const courseById = await fetchCoursesForRounds(playerRounds);
            tournament.upcoming_rounds = playerRounds.map(r => ({
              id: r.id,
              round_number: r.round_number,
              name: r.name,
              date: r.date,
              tee_time: groupTeeTimeByRoundId.get(r.id) ?? null,
              course: courseById.get(r.course_id) ?? null,
              num_holes: r.num_holes,
              status: r.status,
              group_id: groupIdByRoundId.get(r.id) ?? null,
            }));
            tournament.next_round = tournament.upcoming_rounds[0];
          } catch (groupErr) {
            // Non-critical: log but don't fail the whole request
            console.warn('Error fetching playing-group tee times:', groupErr);
          }
        }
      }

      return { data: upcoming, error: null };
    } catch (error) {
      console.error('Error fetching registered tournaments:', error);
      return { data: [], error };
    }
  },

  // Get player's upcoming tournament matches
  async getPlayerTournamentMatches(playerId) {
    try {
      // First get tournaments the player is registered for (include is_hidden to filter)
      const { data: registrations, error: regError } = await supabase
        .from('tournament_players')
        .select(`
          tournament_id,
          team_id,
          tournaments!inner(id, is_hidden)
        `)
        .eq('player_id', playerId)
        .eq('is_active', true);

      if (regError || !registrations?.length) {
        return { data: [], error: regError };
      }

      // Filter out hidden tournaments before extracting IDs
      const visibleRegistrations = registrations.filter(r => !r.tournaments?.is_hidden);
      if (!visibleRegistrations.length) {
        return { data: [], error: null };
      }

      const tournamentIds = visibleRegistrations.map(r => r.tournament_id);
      const teamIds = visibleRegistrations.map(r => r.team_id).filter(Boolean);

      // Get session matches where player's team is participating
      // and tournament is in_progress or scheduled
      // Include match result to check completion status
      const { data: matches, error: matchError } = await supabase
        .from('tournament_session_matches')
        .select(`
          *,
          tournament:tournaments!inner(id, name, status, course_id, course:courses(id, name)),
          day:tournament_days(id, day_number, date, course_id, course:courses(id, name)),
          session:tournament_sessions(id, session_number, name, match_format, course_id, course:courses(id, name)),
          match_course:courses(id, name),
          result:tournament_match_results(status, home_confirmed_at, away_confirmed_at)
        `)
        .in('tournament_id', tournamentIds)
        .in('tournament.status', ['scheduled', 'in_progress'])
        .or(`home_team_id.in.(${teamIds.join(',')}),away_team_id.in.(${teamIds.join(',')})`)
        .order('tee_time', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: true });
      
      // Filter matches client-side:
      // 1. Only show matches where this specific player is assigned (in metadata)
      // 2. Exclude completed matches
      // 3. Exclude matches from hidden tournaments
      const filteredMatches = (matches || []).filter(m => {
        // Check if tournament is hidden
        if (m.tournament?.is_hidden) {
          return false;
        }

        // Check if player is in this match's metadata
        const metadata = m.metadata || {};
        const homePlayers = metadata.home_players || [];
        const awayPlayers = metadata.away_players || [];
        const allPlayerIds = [
          ...homePlayers.map(p => p.player_id),
          ...awayPlayers.map(p => p.player_id)
        ];
        const playerInMatch = allPlayerIds.includes(playerId);

        if (!playerInMatch) {
          return false;
        }

        // If no result exists or result status is not 'completed', show the match
        const result = m.result?.[0] || m.result;
        return !result || result.status !== 'completed';
      });
      
      // Sort by day date, then by tee_time
      filteredMatches.sort((a, b) => {
        const dateA = a.day?.date || '';
        const dateB = b.day?.date || '';
        if (dateA !== dateB) {
          return dateA.localeCompare(dateB);
        }
        // Same day, sort by tee_time
        const timeA = a.tee_time || '';
        const timeB = b.tee_time || '';
        return timeA.localeCompare(timeB);
      });

      if (matchError) {
        console.error('Error fetching tournament matches:', matchError);
        return { data: [], error: matchError };
      }

      // Enrich with team names
      if (filteredMatches?.length) {
        const allTeamIds = [...new Set(filteredMatches.flatMap(m => [m.home_team_id, m.away_team_id]))];
        const { data: teams } = await supabase
          .from('tournament_teams')
          .select('id, name')
          .in('id', allTeamIds);

        const teamMap = {};
        teams?.forEach(t => { teamMap[t.id] = t.name; });

        filteredMatches.forEach(m => {
          m.home_team_name = teamMap[m.home_team_id] || 'Home Team';
          m.away_team_name = teamMap[m.away_team_id] || 'Away Team';
          m.is_home = teamIds.includes(m.home_team_id);
        });
      }

      return { data: filteredMatches, error: null };
    } catch (error) {
      console.error('Tournament service error:', error);
      return { data: [], error };
    }
  },

  // Get a single session match by ID
  async getSessionMatchById(sessionMatchId) {
    try {
      const { data, error } = await supabase
        .from('tournament_session_matches')
        .select('*')
        .eq('id', sessionMatchId)
        .single();
      
      if (error) {
        console.error('Error fetching session match:', error);
        return { data: null, error };
      }
      return { data, error: null };
    } catch (error) {
      console.error('Tournament service error:', error);
      return { data: null, error };
    }
  },

  // Get hole scores for a session match
  async getMatchHoleScores(sessionMatchId) {
    try {
      const { data, error } = await supabase
        .from('tournament_hole_scores')
        .select('*')
        .eq('session_match_id', sessionMatchId)
        .order('hole_number');
      
      if (error) {
        console.error('Error fetching hole scores:', error);
        return { data: [], error };
      }
      return { data: data || [], error: null };
    } catch (error) {
      console.error('Tournament service error:', error);
      return { data: [], error };
    }
  },

  // Batch save hole scores (more efficient than individual saves)
  async saveHoleScoresBatch(scores) {
    try {
      const { data, error } = await supabase
        .from('tournament_hole_scores')
        .upsert(scores, { 
          onConflict: 'session_match_id,player_id,hole_number,is_team_score',
          ignoreDuplicates: false
        });
      
      if (error) {
        console.error('Error saving hole scores:', error);
        return { data: null, error };
      }
      return { data, error: null };
    } catch (error) {
      console.error('Tournament service error:', error);
      return { data: null, error };
    }
  },

  // Subscribe to real-time score updates for a match
  subscribeToMatchScores(sessionMatchId, onScoreUpdate) {
    const channel = supabase
      .channel(`match-scores-${sessionMatchId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tournament_hole_scores',
          filter: `session_match_id=eq.${sessionMatchId}`,
        },
        (payload) => {
          onScoreUpdate(payload);
        }
      )
      .subscribe();
    
    return channel;
  },

  // Unsubscribe from real-time updates
  unsubscribeFromMatch(channel) {
    if (channel) {
      supabase.removeChannel(channel);
    }
  },

  // ============ CACHING METHODS ============
  
  // Cache keys
  CACHE_KEYS: {
    TOURNAMENTS: 'cache_tournaments',
    TOURNAMENT_DETAILS: 'cache_tournament_',
    TOURNAMENT_PLAYERS: 'cache_tournament_players_',
    TOURNAMENT_SCHEDULE: 'cache_tournament_schedule_',
    MATCH_SCORES: 'cache_match_scores_',
    PENDING_SCORES: 'pending_scores',
  },

  // Cache tournament list
  async cacheTournaments(tournaments) {
    try {
      await AsyncStorage.setItem(
        this.CACHE_KEYS.TOURNAMENTS,
        JSON.stringify({ data: tournaments, timestamp: Date.now() })
      );
    } catch (error) {
      console.error('Error caching tournaments:', error);
    }
  },

  // Get cached tournaments
  async getCachedTournaments(maxAgeMs = 5 * 60 * 1000) { // 5 minutes default
    try {
      const cached = await AsyncStorage.getItem(this.CACHE_KEYS.TOURNAMENTS);
      if (cached) {
        const { data, timestamp } = JSON.parse(cached);
        if (Date.now() - timestamp < maxAgeMs) {
          return data;
        }
      }
      return null;
    } catch (error) {
      console.error('Error getting cached tournaments:', error);
      return null;
    }
  },

  // Cache tournament details
  async cacheTournamentDetails(tournamentId, details) {
    try {
      await AsyncStorage.setItem(
        this.CACHE_KEYS.TOURNAMENT_DETAILS + tournamentId,
        JSON.stringify({ data: details, timestamp: Date.now() })
      );
    } catch (error) {
      console.error('Error caching tournament details:', error);
    }
  },

  // Get cached tournament details
  async getCachedTournamentDetails(tournamentId, maxAgeMs = 5 * 60 * 1000) {
    try {
      const cached = await AsyncStorage.getItem(this.CACHE_KEYS.TOURNAMENT_DETAILS + tournamentId);
      if (cached) {
        const { data, timestamp } = JSON.parse(cached);
        if (Date.now() - timestamp < maxAgeMs) {
          return data;
        }
      }
      return null;
    } catch (error) {
      console.error('Error getting cached tournament details:', error);
      return null;
    }
  },

  // Store pending scores for offline sync
  async storePendingScores(sessionMatchId, scores) {
    try {
      const pendingKey = this.CACHE_KEYS.PENDING_SCORES;
      const existing = await AsyncStorage.getItem(pendingKey);
      const pending = existing ? JSON.parse(existing) : {};
      
      pending[sessionMatchId] = {
        scores,
        timestamp: Date.now(),
      };
      
      await AsyncStorage.setItem(pendingKey, JSON.stringify(pending));
      return true;
    } catch (error) {
      console.error('Error storing pending scores:', error);
      return false;
    }
  },

  // Get pending scores for sync
  async getPendingScores() {
    try {
      const pending = await AsyncStorage.getItem(this.CACHE_KEYS.PENDING_SCORES);
      return pending ? JSON.parse(pending) : {};
    } catch (error) {
      console.error('Error getting pending scores:', error);
      return {};
    }
  },

  // Clear pending scores after successful sync
  async clearPendingScores(sessionMatchId) {
    try {
      const pendingKey = this.CACHE_KEYS.PENDING_SCORES;
      const existing = await AsyncStorage.getItem(pendingKey);
      if (existing) {
        const pending = JSON.parse(existing);
        delete pending[sessionMatchId];
        await AsyncStorage.setItem(pendingKey, JSON.stringify(pending));
      }
    } catch (error) {
      console.error('Error clearing pending scores:', error);
    }
  },

  // Sync all pending scores (call when coming back online)
  async syncPendingScores() {
    try {
      const pending = await this.getPendingScores();
      const results = [];
      
      for (const [sessionMatchId, { scores }] of Object.entries(pending)) {
        const { error } = await this.saveHoleScoresBatch(scores);
        if (!error) {
          await this.clearPendingScores(sessionMatchId);
          results.push({ sessionMatchId, success: true });
        } else {
          results.push({ sessionMatchId, success: false, error });
        }
      }
      
      return results;
    } catch (error) {
      console.error('Error syncing pending scores:', error);
      return [];
    }
  },

  // Clear all tournament caches
  async clearCache() {
    try {
      const keys = await AsyncStorage.getAllKeys();
      const cacheKeys = keys.filter(k => k.startsWith('cache_'));
      await AsyncStorage.multiRemove(cacheKeys);
    } catch (error) {
      console.error('Error clearing cache:', error);
    }
  },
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

  getDocumentsService() {
    return documentsService;
  },

  getHistoricalDataService() {
    return historicalDataService;
  },

  getTournamentService() {
    return tournamentService;
  },
  
  getDraftService() {
    // Mobile draft service using direct RPC calls
    return {
      async getActiveSeasonDraft() {
        try {
          // Try active team-based season first, fall back to most recent
          const { data: activeSeasons, error: seasonError } = await supabase
            .from('seasons')
            .select('id, name')
            .eq('is_active', true)
            .eq('season_type', 'team_based')
            .limit(1);

          if (seasonError) throw seasonError;

          let activeSeason = activeSeasons && activeSeasons.length > 0 ? activeSeasons[0] : null;

          if (!activeSeason) {
            const { data: recentSeasons } = await supabase
              .from('seasons')
              .select('id, name')
              .eq('season_type', 'team_based')
              .order('created_at', { ascending: false })
              .limit(1);
            activeSeason = recentSeasons && recentSeasons.length > 0 ? recentSeasons[0] : null;
          }

          if (!activeSeason) {
            return { success: true, data: undefined };
          }

          // Get the draft for that season
          const { data: drafts, error: draftError } = await supabase
            .from('drafts')
            .select('*')
            .eq('season_id', activeSeason.id)
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
            .limit(1);

          if (draftError) throw draftError;

          const draft = drafts && drafts.length > 0 ? drafts[0] : null;
          if (!draft) return { success: true, data: undefined };

          // Get current user's player info for draft participation
          const { data: { user } } = await supabase.auth.getUser();
          let playerInDraft = false;
          let playerTeamName;
          let playerPositionBucket = null;
          let isPlayersTurn = false;

          if (user) {
            const { data: mapping } = await supabase
              .from('player_auth_mappings')
              .select('player_id')
              .eq('auth_user_id', user.id)
              .limit(1);

            if (mapping && mapping.length > 0) {
              const { data: playerDraftAssignments } = await supabase
                .from('draft_picks')
                .select('team_id, position_bucket, teams(id, name)')
                .eq('draft_id', draft.id)
                .eq('player_id', mapping[0].player_id)
                .not('team_id', 'is', null)
                .limit(1);

              if (playerDraftAssignments && playerDraftAssignments.length > 0) {
                playerInDraft = true;
                playerTeamName = playerDraftAssignments[0].teams?.name;
                playerPositionBucket = playerDraftAssignments[0].position_bucket ?? null;

                if (draft.status === 'in_progress') {
                  const teamInfo = playerDraftAssignments[0];
                  const { data: teams } = await supabase
                    .from('teams')
                    .select('id, created_at')
                    .eq('season_id', activeSeason.id)
                    .order('created_at', { ascending: true });

                  if (teams && teams.length > 0) {
                    const sortedTeams = [...teams].sort((a, b) =>
                      new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
                    );

                    let currentTeam;
                    if (draft.snake_direction === 'forward') {
                      currentTeam = sortedTeams[draft.current_pick_index];
                    } else {
                      currentTeam = [...sortedTeams].reverse()[draft.current_pick_index];
                    }

                    isPlayersTurn = currentTeam?.id === teamInfo.team_id;
                  }
                }
              }
            }
          }

          return {
            success: true,
            data: {
              draft: { ...draft, season_name: activeSeason.name },
              season: activeSeason,
              playerInDraft,
              playerTeamName,
              playerPositionBucket,
              isPlayersTurn,
            }
          };
        } catch (error) {
          console.error('Error getting active season draft:', error);
          return { success: false, error: error.message };
        }
      },

      async getDraftState(draftId, filterByTeamId = null) {
        try {
          // Get draft info
          const { data: draftArray, error: draftError } = await supabase
            .from('drafts')
            .select('*')
            .eq('id', draftId)
            .limit(1);
          
          if (draftError) throw draftError;
          const draft = draftArray && draftArray.length > 0 ? draftArray[0] : null;
          if (!draft) return { success: false, error: 'Draft not found' };
          
          // Get teams for this draft's season
          const { data: teams, error: teamsError } = await supabase
            .from('teams')
            .select('id, name, created_at')
            .eq('season_id', draft.season_id)
            .order('created_at', { ascending: true });
          
          if (teamsError) throw teamsError;
          
          // Get all draft picks with player info (use left join, not inner)
          const { data: allPicks, error: picksError } = await supabase
            .from('draft_picks')
            .select(`
              *,
              players (
                name,
                index
              )
            `)
            .eq('draft_id', draftId);
          
          if (picksError) throw picksError;

          // Map picks to include player_name at top level
          const picksWithNames = (allPicks || []).map(pick => ({
            ...pick,
            player_name: pick.players?.name || null,
            handicap_index: pick.players?.index ?? 0,
          }));

          // Separate assigned picks (on teams) from pool players
          const assignedPicks = picksWithNames.filter(pick => pick.team_id !== null);
          const poolPicks = picksWithNames.filter(pick => 
            pick.team_id === null && pick.picked_at === null && pick.position_bucket > 1
          );

          const participatingTeamIds = new Set(
            assignedPicks
              .map((pick) => pick.team_id)
              .filter((teamId) => Boolean(teamId))
          );

          const teamsForDraft = (teams || []).filter((team) => participatingTeamIds.has(team.id));
          
          // Organize assigned picks by team
          const teamsWithPicks = teamsForDraft.map(team => ({
            id: team.id,
            name: team.name,
            picks: assignedPicks.filter(pick => pick.team_id === team.id)
          }));
          
          // Determine current team based on snake direction
          let currentTeam;
          if (draft.status === 'in_progress' && teamsForDraft.length > 0) {
            const sortedTeams = [...teamsForDraft].sort((a, b) => 
              new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
            );

            // team_count is the number of drafting teams; in champion mode this excludes
            // the pre-filled champion team which is intentionally created last.
            const draftOrderTeams = sortedTeams.slice(0, Number(draft.team_count) || sortedTeams.length);

            if (draftOrderTeams.length === 0) {
              return { success: false, error: 'No draft-order teams found for current draft' };
            }
    
            if (draft.snake_direction === 'forward') {
              currentTeam = draftOrderTeams[draft.current_pick_index];
            } else {
              currentTeam = [...draftOrderTeams].reverse()[draft.current_pick_index];
            }
          }
          
          // Build available players from pool picks
          let availablePlayers = poolPicks.map(pick => ({
            player_id: pick.player_id,
            player_name: pick.players?.name || 'Unknown',
            handicap_index: pick.players?.index ?? 0,
            player_position: pick.position_bucket,
            position_bucket: pick.position_bucket
          }));

          // If filtering by team, only show positions the team still needs
          if (filterByTeamId) {
            const teamPicks = assignedPicks.filter(pick => pick.team_id === filterByTeamId);
            const filledPositions = new Set(teamPicks.map(pick => pick.position_bucket));

            // Teams can draft from any bucket that is not yet filled for that team.
            // Players remain locked to their original bucket via position_bucket.
            availablePlayers = availablePlayers.filter(p => !filledPositions.has(p.position_bucket));
          }

          // Sort by position then handicap
          availablePlayers.sort((a, b) => {
            if (a.position_bucket !== b.position_bucket) return a.position_bucket - b.position_bucket;
            return (a.handicap_index ?? 0) - (b.handicap_index ?? 0);
          });
          
          const draftState = {
            draft,
            teams: teamsWithPicks,
            available_players: availablePlayers,
            current_team: currentTeam ? {
              id: currentTeam.id,
              name: currentTeam.name
            } : undefined
          };
          
          return { success: true, data: draftState };
        } catch (error) {
          console.error('Error getting draft state:', error);
          return { success: false, error: error.message };
        }
      },

      async getAvailableDraftPlayers(draftId, teamId = null) {
        // Delegate to getDraftState which already builds the available players list
        const result = await this.getDraftState(draftId, teamId);
        if (result.success) {
          return { success: true, data: result.data.available_players };
        }
        return result;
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
          // Get draft info
          const { data: draft, error: draftError } = await supabase
            .from('drafts')
            .select('*')
            .eq('id', draftId)
            .single();
          
          if (draftError) throw draftError;
          
          // Get all players in the season
          const { data: allPlayers, error: playersError } = await supabase
            .from('players')
            .select('id, name, index, active')
            .eq('active', true);
          
          if (playersError) throw playersError;
          
          // Get all draft picks
          const { data: draftPicks, error: picksError } = await supabase
            .from('draft_picks')
            .select('player_id, team_id, round_number')
            .eq('draft_id', draftId);
          
          if (picksError) throw picksError;
          
          // Get team assignments
          const { data: teamPlayers, error: teamError } = await supabase
            .from('team_players')
            .select('player_id, team_id')
            .eq('season_id', draft.season_id);
          
          if (teamError) throw teamError;
          
          // Find unassigned players
          const draftedPlayerIds = new Set(draftPicks?.map(p => p.player_id) || []);
          const teamPlayerIds = new Set(teamPlayers?.map(p => p.player_id) || []);
          
          const unassignedPlayers = allPlayers?.filter(player => 
            !draftedPlayerIds.has(player.id) && !teamPlayerIds.has(player.id)
          ) || [];
          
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
