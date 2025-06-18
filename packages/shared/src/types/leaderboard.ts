import { Database as SupabaseDatabase } from './supabase';

export type Database = SupabaseDatabase & {
  public: SupabaseDatabase['public'] & {
    Views: {
      leaderboard_view: {
        Row: {
          player_id: string;
          player_name: string | null;
          player_email: string | null;
          team_id: string | null;
          team_name: string | null;
          season_id: string | null;
          matches_played: number | null;
          total_points: number | null;
          average_points: number | null;
          average_gross: number | null;
          average_net: number | null;
          low_gross: number | null;
          low_net: number | null;
          updated_at: string | null;
        };
      };
      player_leaderboard_view: {
        Row: {
          player_id: string;
          player_name: string;
          player_index: number;
          team_id: string | null;
          team_name: string | null;
          team_position: number | null;
          matches_played: number;
          matches_won: number;
          total_points: number;
          average_points: number;
          average_gross_score: number;
          average_net_score: number;
          low_gross_score: number | null;
          low_net_score: number | null;
          position_rank: number;
          overall_rank: number;
          season_id?: string;
        };
      };
      team_leaderboard_view: {
        Row: TeamLeaderboardView;
      };
    };
  };
};

export interface LeaderboardPlayer {
  id: string;
  name: string;
  rank: number;
  player_handicap: number;
  team_id: string;
  team_name: string;
  team_position: number | null;
  matches_played: number;
  matches_won: number;
  total_points: number;
  average_points: number;
  average_gross_score: number;
  average_net_score: number;
  low_gross_score: number | null;
  low_net_score: number | null;
  win_percentage: number;
  position_rank: number;
  overall_rank: number;
}

export interface PlayerLeaderboardEntry {
  player_id: string;
  player_name: string;
  player_index: number;
  team_id: string | null;
  team_name: string | null;
  team_position: number | null;
  matches_played: number;
  matches_won: number;
  total_points: number;
  average_points: number;
  average_gross_score: number;
  average_net_score: number;
  low_gross_score: number | null;
  low_net_score: number | null;
  position_rank: number;
  overall_rank: number;
}

export interface TeamLeaderboardEntry {
  team_id: string;
  team_name: string;
  season_id: string | null;
  matches_played: number;
  matches_won: number;
  total_points: number;
  player_count: number;
  rank: number;
  win_percentage: number;
}

export interface PositionLeaderboard {
  position: number;
  players: PlayerLeaderboardEntry[];
}

// Types for the database views
export interface PlayerLeaderboardView extends PlayerLeaderboardEntry {}
export interface TeamLeaderboardView extends TeamLeaderboardEntry {}

// Export the enhanced Database type
export type { Database as DatabaseWithViews };
