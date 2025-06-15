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
            referencedRelation: "player_upcoming_matches"
            referencedColumns: ["opponent_id"]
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
          opponent_id: string
          opponent_net_score: number | null
          opponent_points: number | null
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
          opponent_id: string
          opponent_net_score?: number | null
          opponent_points?: number | null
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
          opponent_id?: string
          opponent_net_score?: number | null
          opponent_points?: number | null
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
            referencedRelation: "match_details_view"
            referencedColumns: ["match_id"]
          },
          {
            foreignKeyName: "player_matches_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_matches_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "player_upcoming_matches"
            referencedColumns: ["match_id"]
          },
          {
            foreignKeyName: "player_matches_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "upcoming_matches"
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
            referencedRelation: "player_upcoming_matches"
            referencedColumns: ["opponent_id"]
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
            referencedRelation: "player_upcoming_matches"
            referencedColumns: ["opponent_id"]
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
            referencedRelation: "player_upcoming_matches"
            referencedColumns: ["opponent_id"]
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
          rank: number | null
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
          rank?: number | null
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
          rank?: number | null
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
            referencedRelation: "player_upcoming_matches"
            referencedColumns: ["opponent_id"]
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
            referencedRelation: "match_details_view"
            referencedColumns: ["match_id"]
          },
          {
            foreignKeyName: "scores_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scores_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "player_upcoming_matches"
            referencedColumns: ["match_id"]
          },
          {
            foreignKeyName: "scores_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "upcoming_matches"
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
            referencedRelation: "player_upcoming_matches"
            referencedColumns: ["opponent_id"]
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
            referencedRelation: "player_upcoming_matches"
            referencedColumns: ["opponent_id"]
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
            referencedRelation: "player_upcoming_matches"
            referencedColumns: ["opponent_id"]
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
      team_statistics_base: {
        Row: {
          id: string
          team_id: string
          season_id: string
          total_points: number
          matches_played: number
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          team_id: string
          season_id: string
          total_points: number
          matches_played: number
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          team_id?: string
          season_id?: string
          total_points?: number
          matches_played?: number
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: []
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
            referencedRelation: "player_upcoming_matches"
            referencedColumns: ["opponent_id"]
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
            referencedRelation: "player_upcoming_matches"
            referencedColumns: ["opponent_id"]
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
      match_details_view: {
        Row: {
          away_team_id: string | null
          away_team_name: string | null
          course: string | null
          date: string | null
          gross_score: number | null
          home_team_id: string | null
          home_team_name: string | null
          match_id: string | null
          net_score: number | null
          nine_played: string | null
          opponent_id: string | null
          opponent_name: string | null
          player_id: string | null
          player_name: string | null
          points: number | null
          position: number | null
          status: string | null
          team_id: string | null
          week_number: number | null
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
            referencedRelation: "player_upcoming_matches"
            referencedColumns: ["opponent_id"]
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
            referencedRelation: "player_upcoming_matches"
            referencedColumns: ["opponent_id"]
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
      player_matches_extended: {
        Row: {
          course: string | null
          date: string | null
          gross_score: number | null
          id: string | null
          match_id: string | null
          net_score: number | null
          nine_played: string | null
          opponent_id: string | null
          opponent_name: string | null
          player_id: string | null
          player_name: string | null
          points: number | null
          status: string | null
          team_id: string | null
          team_name: string | null
          week_number: number | null
        }
        Relationships: [
          {
            foreignKeyName: "player_matches_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "match_details_view"
            referencedColumns: ["match_id"]
          },
          {
            foreignKeyName: "player_matches_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_matches_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "player_upcoming_matches"
            referencedColumns: ["match_id"]
          },
          {
            foreignKeyName: "player_matches_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "upcoming_matches"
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
            referencedRelation: "player_upcoming_matches"
            referencedColumns: ["opponent_id"]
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
            referencedRelation: "player_upcoming_matches"
            referencedColumns: ["opponent_id"]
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
          rank: number | null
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
          rank?: number | null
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
          rank?: number | null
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
            referencedRelation: "player_upcoming_matches"
            referencedColumns: ["opponent_id"]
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
      player_upcoming_matches: {
        Row: {
          away_team_name: string | null
          course: string | null
          date: string | null
          home_team_name: string | null
          match_id: string | null
          nine_played: string | null
          opponent_id: string | null
          opponent_name: string | null
          player_id: string | null
          tee_time: string | null
        }
        Relationships: [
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
            referencedRelation: "player_upcoming_matches"
            referencedColumns: ["opponent_id"]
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
          away_team_id: string | null
          away_team_name: string | null
          course: string | null
          date: string | null
          home_team_id: string | null
          home_team_name: string | null
          id: string | null
          status: string | null
          week_number: number | null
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
        ]
      }
    }
    Functions: {
      admin_update_team_matches: {
        Args: { team_id_1: string; team_id_2: string; match_date?: string }
        Returns: undefined
      }
      calculate_all_season_statistics: {
        Args: { p_season_id: string }
        Returns: undefined
      }
      calculate_season_statistics: {
        Args: { p_season_id: string; p_player_id: string }
        Returns: undefined
      }
      get_front_nine_ranks: {
        Args: { match_date: string; course_name: string }
        Returns: number[]
      }
      get_orphan_player_matches: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_orphan_player_statistics: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_orphan_scores: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_orphan_team_statistics: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_player_by_email: {
        Args: { email_param: string }
        Returns: Json
      }
      get_player_by_id: {
        Args: { player_id_param: string }
        Returns: Json
      }
      get_tournament_teams_with_players: {
        Args: { p_tournament_id: string }
        Returns: Json
      }
      get_upcoming_match_for_player: {
        Args: { player_id_param: string }
        Returns: Json
      }
      is_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_player_admin: {
        Args: { player_id_param: string }
        Returns: boolean
      }
      populate_match_with_rotation: {
        Args: { match_id_param: string }
        Returns: undefined
      }
      populate_player_matches: {
        Args: { match_id_param: string; nine_played_front_ranks?: number[] }
        Returns: undefined
      }
      populate_upcoming_week_matches: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      refresh_all_statistics: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      refresh_leaderboard: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
