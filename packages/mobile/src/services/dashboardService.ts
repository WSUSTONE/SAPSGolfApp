// Mobile-specific adapter for the shared DashboardService
import { supabaseClient } from './supabaseClient';

// Import types directly from shared files to avoid import errors
import type { SupabaseClient } from '@supabase/supabase-js';

// Define interfaces based on shared package
export interface PlayerInfo {
  id: string;
  name: string;
  index?: number;
  email?: string;
  years_active?: number;
}

export interface UpcomingMatch {
  id: string;
  match_id: string;
  date: string;
  course: string;
  opponent_id: string;
  tee_time?: string;
}

export interface RecentRound {
  id: string;
  date: string;
  course: string;
  gross_score: number;
  net_score: number;
  points: number;
}

export interface LeaderboardStats {
  player_id: string;
  rank: number;
  points: number;
  total_players: number;
  team_id?: string;
  team_name?: string;
  position_in_team?: number;
  handicap?: number;
}

// Create a simplified dashboard service for mobile
export class MobileDashboardService {
  private supabase: SupabaseClient;

  constructor(supabaseClient: SupabaseClient) {
    this.supabase = supabaseClient;
  }

  // Get player info by email (more reliable for mobile)
  async getPlayerByEmail(email: string): Promise<PlayerInfo | null> {
    try {
      const { data, error } = await this.supabase
        .from('players')
        .select('id, name, email, index, years_active')
        .eq('email', email)
        .maybeSingle();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error fetching player by email:', error);
      return null;
    }
  }

  // Get next upcoming match
  async getNextUpcomingMatch(playerId: string): Promise<UpcomingMatch | null> {
    try {
      // First get the next match ID
      const { data: matchData, error: matchError } = await this.supabase
        .from('matches')
        .select('id, date, course, tee_time')
        .gt('date', new Date().toISOString())
        .order('date', { ascending: true })
        .limit(1)
        .maybeSingle();

      if (matchError || !matchData?.id) return null;

      // Then get player-specific match details
      const { data: playerMatch, error: pmError } = await this.supabase
        .from('player_matches')
        .select('id, opponent_id')
        .eq('player_id', playerId)
        .eq('match_id', matchData.id)
        .maybeSingle();

      if (pmError || !playerMatch) return null;

      return {
        id: playerMatch.id,
        match_id: matchData.id,
        date: matchData.date,
        course: matchData.course || 'Unknown Course',
        tee_time: matchData.tee_time || '',
        opponent_id: playerMatch.opponent_id || '',
      };
    } catch (error) {
      console.error('Error fetching next match:', error);
      return null;
    }
  }

  // Get recent rounds
  async getRecentRounds(playerId: string, limit: number = 5): Promise<RecentRound[]> {
    try {
      const { data, error } = await this.supabase
        .from('player_matches')
        .select('id, match_id, matches ( date, course ), gross_score, net_score, points')
        .eq('player_id', playerId)
        .lt('matches.date', new Date().toISOString())
        .order('date', { referencedTable: 'matches', ascending: false })
        .limit(limit);

      if (error) throw error;
      
      if (!data) return [];
      
      return data.map(round => {
        const match = Array.isArray(round.matches) ? round.matches[0] : round.matches;
        return {
          id: round.id,
          date: match?.date || '',
          course: match?.course || '',
          gross_score: round.gross_score || 0,
          net_score: round.net_score || 0,
          points: round.points || 0
        };
      });
    } catch (error) {
      console.error('Error fetching recent rounds:', error);
      return [];
    }
  }

  // Get player leaderboard stats
  async getPlayerLeaderboardStats(playerId: string): Promise<LeaderboardStats | null> {
    try {
      // Get total player count first
      const { count: totalPlayers } = await this.supabase
        .from('player_statistics_base')
        .select('count', { count: 'exact', head: true });
      
      // Try to get player stats
      const { data: statsData, error: statsError } = await this.supabase
        .from('player_statistics_base')
        .select('*')
        .eq('player_id', playerId)
        .maybeSingle();
      
      // Create default stats with minimal data
      const defaultStats: LeaderboardStats = {
        player_id: playerId,
        rank: 0,
        points: 0,
        total_players: totalPlayers || 0,
      };
      
      // If we got an error or no data, try a fallback approach
      if (statsError || !statsData) {
        // Calculate points from player_matches as a fallback
        const { data: matchData } = await this.supabase
          .from('player_matches')
          .select('points')
          .eq('player_id', playerId);
        
        if (matchData && matchData.length > 0) {
          // Calculate points from match data
          const totalPoints = matchData.reduce((sum, match) => sum + (match.points || 0), 0);
          defaultStats.points = totalPoints;
          
          // Get player's team info
          const { data: teamPlayer } = await this.supabase
            .from('team_players')
            .select('team_id, rank')
            .eq('player_id', playerId)
            .maybeSingle();
            
          if (teamPlayer?.team_id) {
            defaultStats.team_id = teamPlayer.team_id;
            
            // Get team name
            const { data: team } = await this.supabase
              .from('teams')
              .select('name')
              .eq('id', teamPlayer.team_id)
              .single();
              
            if (team) {
              defaultStats.team_name = team.name;
            }
          }
          
          // Get player's handicap
          const { data: playerData } = await this.supabase
            .from('players')
            .select('index')
            .eq('id', playerId)
            .single();
          
          if (playerData && playerData.index !== null) {
            defaultStats.handicap = playerData.index;
          }
        }
        
        return defaultStats;
      }
      
      // If we got here, we have stats data
      return {
        player_id: playerId,
        rank: statsData.rank || 0,
        points: statsData.points || statsData.total_points || 0,
        total_players: totalPlayers || 0,
        team_id: statsData.team_id,
        team_name: statsData.team_name,
        position_in_team: statsData.position_in_team,
        handicap: statsData.handicap || statsData.index
      };
    } catch (error) {
      console.error('Error fetching player stats:', error);
      return null;
    }
  }
}

// Create and export a singleton instance
export const mobileDashboardService = new MobileDashboardService(supabaseClient);

export default mobileDashboardService;
