export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      admins: {
        Row: {
          created_at: string | null
          id: string
          player_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          player_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admins_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "admins_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admins_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
        ]
      }
      course_data: {
        Row: {
          course: string
          course_id: string
          created_at: string | null
          hole_number: number
          id: string
          par: number
          stroke_index: number
          tee_id: string | null
          updated_at: string | null
          yardage: number
        }
        Insert: {
          course: string
          course_id: string
          created_at?: string | null
          hole_number: number
          id?: string
          par: number
          stroke_index: number
          tee_id?: string | null
          updated_at?: string | null
          yardage: number
        }
        Update: {
          course?: string
          course_id?: string
          created_at?: string | null
          hole_number?: number
          id?: string
          par?: number
          stroke_index?: number
          tee_id?: string | null
          updated_at?: string | null
          yardage?: number
        }
        Relationships: [
          {
            foreignKeyName: "course_data_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_data_tee_id_fkey"
            columns: ["tee_id"]
            isOneToOne: false
            referencedRelation: "tees"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          city: string | null
          country: string | null
          created_at: string | null
          id: string
          name: string
          state: string | null
          updated_at: string | null
        }
        Insert: {
          city?: string | null
          country?: string | null
          created_at?: string | null
          id?: string
          name: string
          state?: string | null
          updated_at?: string | null
        }
        Update: {
          city?: string | null
          country?: string | null
          created_at?: string | null
          id?: string
          name?: string
          state?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      matches: {
        Row: {
          away_team_id: string
          away_team_score: number | null
          course: string
          course_id: string
          created_at: string | null
          date: string
          home_team_id: string
          home_team_score: number | null
          id: string
          season_id: string
          status: string
          updated_at: string | null
          week_number: number
        }
        Insert: {
          away_team_id: string
          away_team_score?: number | null
          course: string
          course_id: string
          created_at?: string | null
          date: string
          home_team_id: string
          home_team_score?: number | null
          id?: string
          season_id: string
          status?: string
          updated_at?: string | null
          week_number: number
        }
        Update: {
          away_team_id?: string
          away_team_score?: number | null
          course?: string
          course_id?: string
          created_at?: string | null
          date?: string
          home_team_id?: string
          home_team_score?: number | null
          id?: string
          season_id?: string
          status?: string
          updated_at?: string | null
          week_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
        ]
      }
      player_matches: {
        Row: {
          created_at: string | null
          gross_score: number | null
          id: string
          match_id: string
          net_score: number | null
          nine_played: string
          opponent_gross_score: number | null
          opponent_hcp: number | null
          opponent_id: string
          opponent_net_score: number | null
          opponent_points: number | null
          player_hcp: number | null
          player_id: string
          points: number
          position: number | null
          tee_id: string | null
          tee_time: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          gross_score?: number | null
          id?: string
          match_id: string
          net_score?: number | null
          nine_played: string
          opponent_gross_score?: number | null
          opponent_hcp?: number | null
          opponent_id: string
          opponent_net_score?: number | null
          opponent_points?: number | null
          player_hcp?: number | null
          player_id: string
          points?: number
          position?: number | null
          tee_id?: string | null
          tee_time?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          gross_score?: number | null
          id?: string
          match_id?: string
          net_score?: number | null
          nine_played?: string
          opponent_gross_score?: number | null
          opponent_hcp?: number | null
          opponent_id?: string
          opponent_net_score?: number | null
          opponent_points?: number | null
          player_hcp?: number | null
          player_id?: string
          points?: number
          position?: number | null
          tee_id?: string | null
          tee_time?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "player_matches_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_matches_opponent_id_fkey"
            columns: ["opponent_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_matches_opponent_id_fkey"
            columns: ["opponent_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_matches_opponent_id_fkey"
            columns: ["opponent_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_matches_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_matches_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_matches_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_matches_tee_id_fkey"
            columns: ["tee_id"]
            isOneToOne: false
            referencedRelation: "tees"
            referencedColumns: ["id"]
          },
        ]
      }
      player_season_statistics: {
        Row: {
          average_gross_score: number | null
          average_net_score: number | null
          average_points: number | null
          created_at: string | null
          final_rank: number | null
          id: string
          low_gross_score: number | null
          low_net_score: number | null
          matches_played: number | null
          matches_won: number | null
          player_id: string
          player_name: string
          season_id: string
          team_id: string
          team_name: string
          total_points: number | null
        }
        Insert: {
          average_gross_score?: number | null
          average_net_score?: number | null
          average_points?: number | null
          created_at?: string | null
          final_rank?: number | null
          id?: string
          low_gross_score?: number | null
          low_net_score?: number | null
          matches_played?: number | null
          matches_won?: number | null
          player_id: string
          player_name: string
          season_id: string
          team_id: string
          team_name: string
          total_points?: number | null
        }
        Update: {
          average_gross_score?: number | null
          average_net_score?: number | null
          average_points?: number | null
          created_at?: string | null
          final_rank?: number | null
          id?: string
          low_gross_score?: number | null
          low_net_score?: number | null
          matches_played?: number | null
          matches_won?: number | null
          player_id?: string
          player_name?: string
          season_id?: string
          team_id?: string
          team_name?: string
          total_points?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "player_season_statistics_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_season_statistics_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_season_statistics_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_season_statistics_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_season_statistics_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
          {
            foreignKeyName: "player_season_statistics_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "player_season_statistics_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "player_season_statistics_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "player_season_statistics_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      player_statistics_base: {
        Row: {
          average_gross_score: number | null
          average_net_score: number | null
          average_points: number | null
          created_at: string | null
          id: string
          matches_played: number | null
          player_id: string
          player_name: string
          position: number | null
          total_points: number | null
          updated_at: string | null
        }
        Insert: {
          average_gross_score?: number | null
          average_net_score?: number | null
          average_points?: number | null
          created_at?: string | null
          id?: string
          matches_played?: number | null
          player_id: string
          player_name: string
          position?: number | null
          total_points?: number | null
          updated_at?: string | null
        }
        Update: {
          average_gross_score?: number | null
          average_net_score?: number | null
          average_points?: number | null
          created_at?: string | null
          id?: string
          matches_played?: number | null
          player_id?: string
          player_name?: string
          position?: number | null
          total_points?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "player_statistics_base_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_statistics_base_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_statistics_base_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
        ]
      }
      players: {
        Row: {
          created_at: string | null
          date_of_birth: string | null
          email: string
          id: string
          index: number
          name: string
          phone: string | null
          updated_at: string | null
          years_active: number | null
        }
        Insert: {
          created_at?: string | null
          date_of_birth?: string | null
          email: string
          id?: string
          index: number
          name: string
          phone?: string | null
          updated_at?: string | null
          years_active?: number | null
        }
        Update: {
          created_at?: string | null
          date_of_birth?: string | null
          email?: string
          id?: string
          index?: number
          name?: string
          phone?: string | null
          updated_at?: string | null
          years_active?: number | null
        }
        Relationships: []
      }
      scores: {
        Row: {
          created_at: string | null
          gross_score: number
          hole_number: number
          id: string
          match_id: string
          opponent_id: string
          player_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          gross_score: number
          hole_number: number
          id?: string
          match_id: string
          opponent_id: string
          player_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          gross_score?: number
          hole_number?: number
          id?: string
          match_id?: string
          opponent_id?: string
          player_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scores_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scores_opponent_id_fkey"
            columns: ["opponent_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "scores_opponent_id_fkey"
            columns: ["opponent_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scores_opponent_id_fkey"
            columns: ["opponent_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
        ]
      }
      seasons: {
        Row: {
          created_at: string | null
          created_by: string | null
          creator: string | null
          end_date: string
          id: string
          is_active: boolean | null
          name: string
          start_date: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          creator?: string | null
          end_date: string
          id?: string
          is_active?: boolean | null
          name: string
          start_date: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          creator?: string | null
          end_date?: string
          id?: string
          is_active?: boolean | null
          name?: string
          start_date?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      team_players: {
        Row: {
          created_at: string | null
          id: string
          player_id: string
          position: number
          team_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          player_id: string
          position: number
          team_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          player_id?: string
          position?: number
          team_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "team_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          created_at: string | null
          id: string
          name: string
          season_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          name: string
          season_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          name?: string
          season_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "teams_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teams_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
        ]
      }
      tees: {
        Row: {
          color: string
          course_id: string | null
          created_at: string | null
          id: string
          name: string
          rating: number
          slope: number
          updated_at: string | null
        }
        Insert: {
          color: string
          course_id?: string | null
          created_at?: string | null
          id?: string
          name: string
          rating: number
          slope: number
          updated_at?: string | null
        }
        Update: {
          color?: string
          course_id?: string | null
          created_at?: string | null
          id?: string
          name?: string
          rating?: number
          slope?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tees_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_players: {
        Row: {
          created_at: string | null
          handicap: number | null
          id: string
          player_id: string
          position: number | null
          team_id: string | null
          total_score: number | null
          tournament_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          handicap?: number | null
          id?: string
          player_id: string
          position?: number | null
          team_id?: string | null
          total_score?: number | null
          tournament_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          handicap?: number | null
          id?: string
          player_id?: string
          position?: number | null
          team_id?: string | null
          total_score?: number | null
          tournament_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_players_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_rounds: {
        Row: {
          created_at: string | null
          date: string
          id: string
          round_number: number
          status: string
          tournament_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          date: string
          id?: string
          round_number: number
          status?: string
          tournament_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          date?: string
          id?: string
          round_number?: number
          status?: string
          tournament_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_rounds_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_scores: {
        Row: {
          created_at: string | null
          hole_number: number
          id: string
          player_id: string
          round_id: string
          score: number
          team_id: string | null
          tournament_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          hole_number: number
          id?: string
          player_id: string
          round_id: string
          score: number
          team_id?: string | null
          tournament_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          hole_number?: number
          id?: string
          player_id?: string
          round_id?: string
          score?: number
          team_id?: string | null
          tournament_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_scores_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "tournament_rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_scores_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_scores_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_teams: {
        Row: {
          created_at: string | null
          id: string
          name: string
          position: number | null
          total_score: number | null
          tournament_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          name: string
          position?: number | null
          total_score?: number | null
          tournament_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          name?: string
          position?: number | null
          total_score?: number | null
          tournament_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_teams_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournaments: {
        Row: {
          course_id: string | null
          created_at: string | null
          description: string | null
          end_date: string
          id: string
          name: string
          scoring_type: string
          season_id: string | null
          start_date: string
          status: string
          team_size: number | null
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          course_id?: string | null
          created_at?: string | null
          description?: string | null
          end_date: string
          id?: string
          name: string
          scoring_type: string
          season_id?: string | null
          start_date: string
          status?: string
          team_size?: number | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          course_id?: string | null
          created_at?: string | null
          description?: string | null
          end_date?: string
          id?: string
          name?: string
          scoring_type?: string
          season_id?: string | null
          start_date?: string
          status?: string
          team_size?: number | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournaments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournaments_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournaments_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
        ]
      }
    }
    Views: {
      leaderboard_view: {
        Row: {
          average_gross: number | null
          average_net: number | null
          average_points: number | null
          low_gross: number | null
          low_net: number | null
          matches_played: number | null
          player_email: string | null
          player_id: string | null
          player_name: string | null
          position: number | null
          rank: number | null
          team_id: string | null
          team_name: string | null
          total_points: number | null
        }
        Relationships: []
      }
      player_matches_extended: {
        Row: {
          created_at: string | null
          gross_score: number | null
          id: string | null
          match_id: string | null
          net_score: number | null
          nine_played: string | null
          opponent_gross_score: number | null
          opponent_hcp: number | null
          opponent_id: string | null
          opponent_net_score: number | null
          opponent_points: number | null
          player_hcp: number | null
          player_id: string | null
          points: number | null
          position: number | null
          tee_id: string | null
          tee_time: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          gross_score?: number | null
          id?: string | null
          match_id?: string | null
          net_score?: number | null
          nine_played?: string | null
          opponent_gross_score?: number | null
          opponent_hcp?: number | null
          opponent_id?: string | null
          opponent_net_score?: number | null
          opponent_points?: number | null
          player_hcp?: number | null
          player_id?: string | null
          points?: number | null
          position?: number | null
          tee_id?: string | null
          tee_time?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          gross_score?: number | null
          id?: string | null
          match_id?: string | null
          net_score?: number | null
          nine_played?: string | null
          opponent_gross_score?: number | null
          opponent_hcp?: number | null
          opponent_id?: string | null
          opponent_net_score?: number | null
          opponent_points?: number | null
          player_hcp?: number | null
          player_id?: string | null
          points?: number | null
          position?: number | null
          tee_id?: string | null
          tee_time?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "player_matches_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_matches_opponent_id_fkey"
            columns: ["opponent_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_matches_opponent_id_fkey"
            columns: ["opponent_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_matches_opponent_id_fkey"
            columns: ["opponent_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_matches_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_matches_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_matches_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_matches_tee_id_fkey"
            columns: ["tee_id"]
            isOneToOne: false
            referencedRelation: "tees"
            referencedColumns: ["id"]
          },
        ]
      }
      player_statistics: {
        Row: {
          average_gross_score: number | null
          average_net_score: number | null
          average_points: number | null
          created_at: string | null
          id: string | null
          matches_played: number | null
          player_id: string | null
          player_name: string | null
          position: number | null
          total_points: number | null
          updated_at: string | null
        }
        Insert: {
          average_gross_score?: number | null
          average_net_score?: number | null
          average_points?: number | null
          created_at?: string | null
          id?: string | null
          matches_played?: number | null
          player_id?: string | null
          player_name?: string | null
          position?: number | null
          total_points?: number | null
          updated_at?: string | null
        }
        Update: {
          average_gross_score?: number | null
          average_net_score?: number | null
          average_points?: number | null
          created_at?: string | null
          id?: string | null
          matches_played?: number | null
          player_id?: string | null
          player_name?: string | null
          position?: number | null
          total_points?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "player_statistics_base_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_statistics_base_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_statistics_base_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
        ]
      }
      simplified_leaderboard_view: {
        Row: {
          matches_played: number | null
          player_email: string | null
          player_id: string | null
          player_name: string | null
          position: number | null
          rank: number | null
          team_id: string | null
          team_name: string | null
          total_points: number | null
        }
        Relationships: []
      }
      team_standings: {
        Row: {
          matches_played: number | null
          rank: number | null
          season_id: string | null
          season_name: string | null
          team_id: string | null
          team_name: string | null
          total_points: number | null
        }
        Relationships: []
      }
      upcoming_matches: {
        Row: {
          created_at: string | null
          gross_score: number | null
          id: string | null
          match_id: string | null
          net_score: number | null
          nine_played: string | null
          opponent_gross_score: number | null
          opponent_hcp: number | null
          opponent_id: string | null
          opponent_net_score: number | null
          opponent_points: number | null
          player_hcp: number | null
          player_id: string | null
          points: number | null
          position: number | null
          tee_id: string | null
          tee_time: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          gross_score?: number | null
          id?: string | null
          match_id?: string | null
          net_score?: number | null
          nine_played?: string | null
          opponent_gross_score?: number | null
          opponent_hcp?: number | null
          opponent_id?: string | null
          opponent_net_score?: number | null
          opponent_points?: number | null
          player_hcp?: number | null
          player_id?: string | null
          points?: number | null
          position?: number | null
          tee_id?: string | null
          tee_time?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          gross_score?: number | null
          id?: string | null
          match_id?: string | null
          net_score?: number | null
          nine_played?: string | null
          opponent_gross_score?: number | null
          opponent_hcp?: number | null
          opponent_id?: string | null
          opponent_net_score?: number | null
          opponent_points?: number | null
          player_hcp?: number | null
          player_id?: string | null
          points?: number | null
          position?: number | null
          tee_id?: string | null
          tee_time?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "player_matches_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_matches_opponent_id_fkey"
            columns: ["opponent_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_matches_opponent_id_fkey"
            columns: ["opponent_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_matches_opponent_id_fkey"
            columns: ["opponent_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_matches_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_matches_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_matches_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_matches_tee_id_fkey"
            columns: ["tee_id"]
            isOneToOne: false
            referencedRelation: "tees"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      get_active_players: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string | null
          date_of_birth: string | null
          email: string
          id: string
          index: number
          name: string
          phone: string | null
          updated_at: string | null
          years_active: number | null
        }[]
      }
      get_all_players: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string | null
          date_of_birth: string | null
          email: string
          id: string
          index: number
          name: string
          phone: string | null
          updated_at: string | null
          years_active: number | null
        }[]
      }
      get_all_seasons: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string | null
          created_by: string | null
          creator: string | null
          end_date: string
          id: string
          is_active: boolean | null
          name: string
          start_date: string
          updated_at: string | null
        }[]
      }
      get_course_holes: {
        Args: { p_course_id: string; p_tee_id: string }
        Returns: {
          id: string
          course: string
          hole_number: number
          par: number
          yardage: number
          stroke_index: number
          created_at: string
          updated_at: string
          course_id: string
          tee_id: string
        }[]
      }
      get_match_details: {
        Args: { p_match_id: string }
        Returns: {
          match_id: string
          date: string
          status: string
          course_name: string
          season_name: string
          home_team_name: string
          away_team_name: string
          player_match_id: string
          player_id: string
          player_name: string
          opponent_id: string
          opponent_name: string
          tee_time: string
          nine_played: Database["public"]["Enums"]["nine_played"]
        }[]
      }
      get_next_upcoming_match: {
        Args: { p_player_id: string }
        Returns: {
          id: string
          match_id: string
          date: string
          course: string
          opponent_id: string
          opponent_team_name: string
          opponent_player_name: string
          tee_time: string
          nine_played: Database["public"]["Enums"]["nine_played"]
          season_id: string
          season_name: string
        }[]
      }
      get_player_by_id: {
        Args: { p_player_id: string }
        Returns: {
          id: string
          name: string
          email: string
          phone: string
          index: number
          date_of_birth: string
          years_active: number
          created_at: string
          updated_at: string
        }[]
      }
      get_player_details: {
        Args: { p_player_id: string }
        Returns: {
          profile: Json
          current_season_stats: Json
          match_history: Json[]
          seasons: Json[]
        }[]
      }
      get_player_leaderboard: {
        Args: { season_id_param: string | null }
        Returns: {
          player_id: string
          player_name: string
          team_id: string
          team_name: string
          total_points: number
          matches_played: number
          average_points: number
          average_gross_score: number
          average_net_score: number
          position: number
          team_position: number
          low_gross_score: number | null
          low_net_score: number | null
        }[]
      }
      get_player_leaderboard_stats: {
        Args: { p_player_id: string }
        Returns: {
          player_id: string
          rank: number
          points: number
          total_players: number
          team_rank: number
          position_in_team: number
          handicap: number
          team_id: string
          team_name: string
        }[]
      }
      get_player_matches_by_status: {
        Args: { p_player_id: string; p_statuses: string[] }
        Returns: {
          id: string
          match_id: string
          date: string
          season_id: string
          course_id: string
          course_name: string
          week_number: number
          status: string
          tee_time: string
          tee_id: string
          player_id: string
          player_name: string
          player_index: number
          opponent_index: number
          player_handicap: number
          opponent_handicap: number
          position: number
          team_id: string
          opponent_team_id: string
          team_name: string
          opponent_team_name: string
          opponent_id: string
          opponent_name: string
          nine_played: Database["public"]["Enums"]["nine_played"]
          points: number
          opponent_points: number
          gross_score: number
          net_score: number
          opponent_gross_score: number
          opponent_net_score: number
        }[]
      }
      get_player_team_info: {
        Args: { p_player_id: string }
        Returns: {
          team_id: string
          team_name: string
          player_position: number
        }[]
      }
      get_tournament_teams_with_players: {
        Args: { p_tournament_id: string }
        Returns: {
          team_id: string
          team_name: string
          team_captain_id: string
          player_id: string
          player_name: string
          player_position: number
          player_index: number
        }[]
      }
      is_admin: {
        Args: Record<PropertyKey, never> | { p_player_id: string }
        Returns: boolean
      }
      is_player_admin: {
        Args: { player_id_param: string }
        Returns: boolean
      }
      populate_player_matches_for_week: {
        Args: { p_week_number: number }
        Returns: undefined
      }
      refresh_leaderboard: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      get_courses_by_name: {
        Args: { course_names: string[] }
        Returns: {
          id: string
          name: string
          created_at: string | null
          updated_at: string | null
        }[]
      }
      get_course_by_id: {
        Args: { course_id: string }
        Returns: {
          id: string
          name: string
        }
      }
      create_team_match: {
        Args: {
          p_home_team_id: string
          p_away_team_id: string
          p_date: string
          p_course_id: string
          p_course: string
          p_week_number: number
          p_season_id: string
          p_status: string
        }
        Returns: Database['public']['Tables']['matches']['Row']
      }
      get_course_tees: {
        Args: { p_course_id: string }
        Returns: {
          id: string
          name: string
          color: string
          slope: number
          rating: number
          course_id: string
          created_at: string | null
          updated_at: string | null
        }[]
      }
      update_player_match_handicaps: {
        Args: {
          p_player_match_id: string
          p_player_handicap: number
          p_opponent_handicap: number
        }
        Returns: boolean
      }
      update_player_matches_for_team: {
        Args: { team_id_param: string }
        Returns: undefined
      }
      get_player_last_20_gross: {
        Args: { p_player_id: string }
        Returns: {
          match_id: string
          round_date: string
          course_id: string
          course_name: string
          tee_id: string | null
          tee_name: string
          gross_total: number
        }[]
      }
      get_player_9h_differentials: {
        Args: { p_player_id: string }
        Returns: {
          match_id: string
          round_date: string
          course_name: string
          tee_name: string
          gross_total: number
          rating: number | null
          slope: number | null
          differential: number | null
        }[]
      }
      compute_player_index_from_gross: {
        Args: { p_player_id: string }
        Returns: number | null
      }
      update_player_index_from_gross: {
        Args: { p_player_id: string }
        Returns: number | null
      }
      update_all_player_indexes: {
        Args: Record<PropertyKey, never>
        Returns: {
          player_id: string
          player_name: string
          new_index: number | null
          updated: boolean
        }[]
      }
      get_player_handicap_card: {
        Args: { p_player_id: string }
        Returns: {
          round_date: string
          course_name: string
          tee_name: string
          gross_total: number
          differential: number | null
        }[]
      }
    }
    Enums: {
      nine_played: "front" | "back"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DefaultSchema = Database[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof Database },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof Database
  }
    ? keyof (Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        Database[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof Database }
  ? (Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      Database[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof Database },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof Database
  }
    ? keyof Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof Database }
  ? Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof Database },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof Database
  }
    ? keyof Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof Database }
  ? Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof Database },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof Database
  }
    ? keyof Database[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof Database }
  ? Database[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof Database },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof Database
  }
    ? keyof Database[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof Database }
  ? Database[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      nine_played: ["front", "back"],
    },
  },
} as const
