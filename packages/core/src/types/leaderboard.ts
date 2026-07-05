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
  position: number;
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
  player_position: number;
  overall_rank: number;
}

export interface PlayerLeaderboardEntry {
  player_id: string;
  player_name: string;
  player_index: number;
  year_joined: number | null;
  team_id: string | null;
  team_name: string | null;
  team_position: number | null;
  matches_played: number;
  matches_won: number;
  total_points: number;
  times_absent?: number;
  first_half_absences?: number;
  second_half_absences?: number;
  average_points: number;
  average_gross_score: number;
  average_net_score: number;
  low_gross_score: number | null;
  low_net_score: number | null;
  player_position: number;
  overall_rank: number;
  profile_photo_url?: string | null;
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
  // Split-season fields (when seasons.split_week_number is set)
  has_split?: boolean;
  first_half_points?: number;
  first_half_wins?: number;
  first_half_matches?: number;
  first_half_rank?: number;
  second_half_points?: number;
  second_half_wins?: number;
  second_half_matches?: number;
  second_half_rank?: number;
}

// Types for the database views
export interface PlayerLeaderboardView extends PlayerLeaderboardEntry {}
export interface TeamLeaderboardView extends TeamLeaderboardEntry {}

// Export the enhanced Database type
export type { Database as DatabaseWithViews };
