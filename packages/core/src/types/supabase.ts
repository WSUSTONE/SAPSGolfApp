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
            referencedRelation: "linked_players"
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
          {
            foreignKeyName: "admins_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
        ]
      }
      app_config: {
        Row: {
          key: string
          updated_at: string | null
          value: string
        }
        Insert: {
          key: string
          updated_at?: string | null
          value: string
        }
        Update: {
          key?: string
          updated_at?: string | null
          value?: string
        }
        Relationships: []
      }
      app_releases: {
        Row: {
          latest_version: string
          min_version: string | null
          platform: string
          release_notes: string | null
          updated_at: string
        }
        Insert: {
          latest_version: string
          min_version?: string | null
          platform: string
          release_notes?: string | null
          updated_at?: string
        }
        Update: {
          latest_version?: string
          min_version?: string | null
          platform?: string
          release_notes?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      banner_messages: {
        Row: {
          auto_hide_duration: number | null
          created_at: string
          created_by: string | null
          end_date: string | null
          id: string
          is_active: boolean
          message: string
          severity: string
          start_date: string | null
          storage_key: string | null
          updated_at: string
        }
        Insert: {
          auto_hide_duration?: number | null
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          id?: string
          is_active?: boolean
          message: string
          severity?: string
          start_date?: string | null
          storage_key?: string | null
          updated_at?: string
        }
        Update: {
          auto_hide_duration?: number | null
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          id?: string
          is_active?: boolean
          message?: string
          severity?: string
          start_date?: string | null
          storage_key?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      best_ball_matchups: {
        Row: {
          away_team_id: string
          created_at: string
          home_team_id: string
          id: string
          season_id: string
          week_number: number
        }
        Insert: {
          away_team_id: string
          created_at?: string
          home_team_id: string
          id?: string
          season_id: string
          week_number: number
        }
        Update: {
          away_team_id?: string
          created_at?: string
          home_team_id?: string
          id?: string
          season_id?: string
          week_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "best_ball_matchups_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_player_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "best_ball_matchups_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "best_ball_matchups_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_week_totals"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "best_ball_matchups_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_actual_team_id"]
          },
          {
            foreignKeyName: "best_ball_matchups_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_team_id"]
          },
          {
            foreignKeyName: "best_ball_matchups_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["player_team_id"]
          },
          {
            foreignKeyName: "best_ball_matchups_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "best_ball_matchups_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "best_ball_matchups_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "best_ball_matchups_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "best_ball_matchups_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "teams_with_players_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "best_ball_matchups_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_player_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "best_ball_matchups_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "best_ball_matchups_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_week_totals"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "best_ball_matchups_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_actual_team_id"]
          },
          {
            foreignKeyName: "best_ball_matchups_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_team_id"]
          },
          {
            foreignKeyName: "best_ball_matchups_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["player_team_id"]
          },
          {
            foreignKeyName: "best_ball_matchups_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "best_ball_matchups_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "best_ball_matchups_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "best_ball_matchups_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "best_ball_matchups_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "teams_with_players_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "best_ball_matchups_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "best_ball_matchups_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
        ]
      }
      best_ball_scores: {
        Row: {
          gross: number | null
          hole: number
          matchup_id: string
          net: number | null
          player_id: string
          updated_at: string
        }
        Insert: {
          gross?: number | null
          hole: number
          matchup_id: string
          net?: number | null
          player_id: string
          updated_at?: string
        }
        Update: {
          gross?: number | null
          hole?: number
          matchup_id?: string
          net?: number | null
          player_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "best_ball_scores_matchup_id_fkey"
            columns: ["matchup_id"]
            isOneToOne: false
            referencedRelation: "best_ball_matchups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "best_ball_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "best_ball_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "best_ball_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "best_ball_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
        ]
      }
      board_members: {
        Row: {
          created_at: string
          display_order: number
          end_date: string | null
          id: string
          is_active: boolean
          is_voting: boolean
          player_id: string | null
          position_title: string
          start_date: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          display_order?: number
          end_date?: string | null
          id?: string
          is_active?: boolean
          is_voting?: boolean
          player_id?: string | null
          position_title: string
          start_date?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_order?: number
          end_date?: string | null
          id?: string
          is_active?: boolean
          is_voting?: boolean
          player_id?: string | null
          position_title?: string
          start_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "board_members_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "board_members_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "board_members_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "board_members_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_events: {
        Row: {
          created_at: string
          device_calendar_id: string | null
          device_event_id: string | null
          end_time: string | null
          event_type: string
          id: string
          last_synced_at: string | null
          location: string | null
          match_id: string | null
          platform: string
          player_id: string
          start_time: string
          sync_hash: string | null
          title: string
          tournament_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          device_calendar_id?: string | null
          device_event_id?: string | null
          end_time?: string | null
          event_type: string
          id?: string
          last_synced_at?: string | null
          location?: string | null
          match_id?: string | null
          platform: string
          player_id: string
          start_time: string
          sync_hash?: string | null
          title: string
          tournament_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          device_calendar_id?: string | null
          device_event_id?: string | null
          end_time?: string | null
          event_type?: string
          id?: string
          last_synced_at?: string | null
          location?: string | null
          match_id?: string | null
          platform?: string
          player_id?: string
          start_time?: string
          sync_hash?: string | null
          title?: string
          tournament_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_events_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "active_matches_only"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_events_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_events_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "calendar_events_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_events_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "calendar_events_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_events_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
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
      course_greens: {
        Row: {
          course_id: string
          gap_meters: number | null
          green_lat: number
          green_lng: number
          green_outline: Json | null
          hole_number: number
          imported_at: string
          par: number | null
          source: string
          source_green_id: number | null
          status: string
          tee_lat: number | null
          tee_lng: number | null
        }
        Insert: {
          course_id: string
          gap_meters?: number | null
          green_lat: number
          green_lng: number
          green_outline?: Json | null
          hole_number: number
          imported_at?: string
          par?: number | null
          source?: string
          source_green_id?: number | null
          status?: string
          tee_lat?: number | null
          tee_lng?: number | null
        }
        Update: {
          course_id?: string
          gap_meters?: number | null
          green_lat?: number
          green_lng?: number
          green_outline?: Json | null
          hole_number?: number
          imported_at?: string
          par?: number | null
          source?: string
          source_green_id?: number | null
          status?: string
          tee_lat?: number | null
          tee_lng?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "course_greens_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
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
          latitude: number | null
          longitude: number | null
          name: string
          opengolf_alias_ids: string[]
          opengolf_course_id: string | null
          state: string | null
          updated_at: string | null
        }
        Insert: {
          city?: string | null
          country?: string | null
          created_at?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          name: string
          opengolf_alias_ids?: string[]
          opengolf_course_id?: string | null
          state?: string | null
          updated_at?: string | null
        }
        Update: {
          city?: string | null
          country?: string | null
          created_at?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          name?: string
          opengolf_alias_ids?: string[]
          opengolf_course_id?: string | null
          state?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      documents: {
        Row: {
          doc_type: string
          id: string
          storage_path: string
          title: string
          uploaded_at: string
          uploaded_by: string | null
          version: string
        }
        Insert: {
          doc_type: string
          id?: string
          storage_path: string
          title: string
          uploaded_at?: string
          uploaded_by?: string | null
          version: string
        }
        Update: {
          doc_type?: string
          id?: string
          storage_path?: string
          title?: string
          uploaded_at?: string
          uploaded_by?: string | null
          version?: string
        }
        Relationships: []
      }
      draft_picks: {
        Row: {
          draft_id: string
          id: string
          pick_number: number | null
          picked_at: string | null
          picked_by: string | null
          player_id: string
          position_bucket: number
          round_number: number | null
          team_id: string | null
        }
        Insert: {
          draft_id: string
          id?: string
          pick_number?: number | null
          picked_at?: string | null
          picked_by?: string | null
          player_id: string
          position_bucket: number
          round_number?: number | null
          team_id?: string | null
        }
        Update: {
          draft_id?: string
          id?: string
          pick_number?: number | null
          picked_at?: string | null
          picked_by?: string | null
          player_id?: string
          position_bucket?: number
          round_number?: number | null
          team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "draft_picks_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_picks_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "draft_picks_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_picks_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "draft_picks_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_picks_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_player_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "draft_picks_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "draft_picks_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_week_totals"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "draft_picks_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_actual_team_id"]
          },
          {
            foreignKeyName: "draft_picks_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_team_id"]
          },
          {
            foreignKeyName: "draft_picks_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["player_team_id"]
          },
          {
            foreignKeyName: "draft_picks_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "draft_picks_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "draft_picks_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "draft_picks_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_picks_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams_with_players_view"
            referencedColumns: ["team_id"]
          },
        ]
      }
      draft_queue: {
        Row: {
          created_at: string
          created_by: string | null
          draft_id: string
          id: string
          owner_player_id: string | null
          player_id: string
          queue_order: number
          team_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          draft_id: string
          id?: string
          owner_player_id?: string | null
          player_id: string
          queue_order: number
          team_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          draft_id?: string
          id?: string
          owner_player_id?: string | null
          player_id?: string
          queue_order?: number
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "draft_queue_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_queue_owner_player_id_fkey"
            columns: ["owner_player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "draft_queue_owner_player_id_fkey"
            columns: ["owner_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_queue_owner_player_id_fkey"
            columns: ["owner_player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "draft_queue_owner_player_id_fkey"
            columns: ["owner_player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_queue_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "draft_queue_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_queue_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "draft_queue_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_queue_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_player_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "draft_queue_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "draft_queue_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_week_totals"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "draft_queue_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_actual_team_id"]
          },
          {
            foreignKeyName: "draft_queue_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_team_id"]
          },
          {
            foreignKeyName: "draft_queue_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["player_team_id"]
          },
          {
            foreignKeyName: "draft_queue_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "draft_queue_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "draft_queue_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "draft_queue_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_queue_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams_with_players_view"
            referencedColumns: ["team_id"]
          },
        ]
      }
      drafts: {
        Row: {
          champion_team_id: string | null
          created_at: string | null
          current_pick_index: number | null
          current_round: number | null
          draft_date: string | null
          id: string
          season_id: string
          snake_direction: string | null
          status: string
          team_count: number
          updated_at: string | null
        }
        Insert: {
          champion_team_id?: string | null
          created_at?: string | null
          current_pick_index?: number | null
          current_round?: number | null
          draft_date?: string | null
          id?: string
          season_id: string
          snake_direction?: string | null
          status?: string
          team_count: number
          updated_at?: string | null
        }
        Update: {
          champion_team_id?: string | null
          created_at?: string | null
          current_pick_index?: number | null
          current_round?: number | null
          draft_date?: string | null
          id?: string
          season_id?: string
          snake_direction?: string | null
          status?: string
          team_count?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "drafts_champion_team_id_fkey"
            columns: ["champion_team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_player_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "drafts_champion_team_id_fkey"
            columns: ["champion_team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "drafts_champion_team_id_fkey"
            columns: ["champion_team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_week_totals"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "drafts_champion_team_id_fkey"
            columns: ["champion_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_actual_team_id"]
          },
          {
            foreignKeyName: "drafts_champion_team_id_fkey"
            columns: ["champion_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_team_id"]
          },
          {
            foreignKeyName: "drafts_champion_team_id_fkey"
            columns: ["champion_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["player_team_id"]
          },
          {
            foreignKeyName: "drafts_champion_team_id_fkey"
            columns: ["champion_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "drafts_champion_team_id_fkey"
            columns: ["champion_team_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "drafts_champion_team_id_fkey"
            columns: ["champion_team_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "drafts_champion_team_id_fkey"
            columns: ["champion_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drafts_champion_team_id_fkey"
            columns: ["champion_team_id"]
            isOneToOne: false
            referencedRelation: "teams_with_players_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "drafts_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: true
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drafts_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: true
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
        ]
      }
      flyers: {
        Row: {
          created_at: string
          description: string | null
          display_order: number
          file_name: string
          file_path: string
          file_size: number | null
          file_type: string
          id: string
          is_active: boolean
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          display_order?: number
          file_name: string
          file_path: string
          file_size?: number | null
          file_type: string
          id?: string
          is_active?: boolean
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          display_order?: number
          file_name?: string
          file_path?: string
          file_size?: number | null
          file_type?: string
          id?: string
          is_active?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      historical_scorecards: {
        Row: {
          adjusted_gross_score: number | null
          course_id: string
          course_rating: number
          created_at: string | null
          differential: number
          gross_score: number
          id: string
          nine_played: string | null
          notes: string | null
          player_id: string
          playing_conditions_calculation: number | null
          round_date: string
          season_id: string | null
          slope_rating: number
          tee_id: string | null
          updated_at: string | null
        }
        Insert: {
          adjusted_gross_score?: number | null
          course_id: string
          course_rating: number
          created_at?: string | null
          differential: number
          gross_score: number
          id?: string
          nine_played?: string | null
          notes?: string | null
          player_id: string
          playing_conditions_calculation?: number | null
          round_date: string
          season_id?: string | null
          slope_rating: number
          tee_id?: string | null
          updated_at?: string | null
        }
        Update: {
          adjusted_gross_score?: number | null
          course_id?: string
          course_rating?: number
          created_at?: string | null
          differential?: number
          gross_score?: number
          id?: string
          nine_played?: string | null
          notes?: string | null
          player_id?: string
          playing_conditions_calculation?: number | null
          round_date?: string
          season_id?: string | null
          slope_rating?: number
          tee_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "historical_scorecards_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historical_scorecards_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "historical_scorecards_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historical_scorecards_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "historical_scorecards_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historical_scorecards_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historical_scorecards_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
          {
            foreignKeyName: "historical_scorecards_tee_id_fkey"
            columns: ["tee_id"]
            isOneToOne: false
            referencedRelation: "tees"
            referencedColumns: ["id"]
          },
        ]
      }
      historical_tournament_scores: {
        Row: {
          course_nickname: string
          created_at: string
          differential: number
          gross_score: number
          id: string
          player_id: string
          rating: number
          round_number: number
          season_id: string | null
          slope: number
          source: string
          updated_at: string
        }
        Insert: {
          course_nickname: string
          created_at?: string
          differential: number
          gross_score: number
          id?: string
          player_id: string
          rating: number
          round_number: number
          season_id?: string | null
          slope: number
          source?: string
          updated_at?: string
        }
        Update: {
          course_nickname?: string
          created_at?: string
          differential?: number
          gross_score?: number
          id?: string
          player_id?: string
          rating?: number
          round_number?: number
          season_id?: string | null
          slope?: number
          source?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "historical_tournament_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "historical_tournament_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historical_tournament_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "historical_tournament_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historical_tournament_scores_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historical_tournament_scores_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
        ]
      }
      horse_race_scores: {
        Row: {
          created_at: string
          gross_total: number | null
          hole_scores: Json
          id: string
          net_total: number | null
          notes: string | null
          round_id: string
          team_id: string
          tournament_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          gross_total?: number | null
          hole_scores?: Json
          id?: string
          net_total?: number | null
          notes?: string | null
          round_id: string
          team_id: string
          tournament_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          gross_total?: number | null
          hole_scores?: Json
          id?: string
          net_total?: number | null
          notes?: string | null
          round_id?: string
          team_id?: string
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "horse_race_scores_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "tournament_rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "horse_race_scores_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "horse_race_scores_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      kp_winners: {
        Row: {
          created_at: string | null
          hole_number: number
          id: string
          player_id: string | null
          season_id: string
          week_number: number
        }
        Insert: {
          created_at?: string | null
          hole_number: number
          id?: string
          player_id?: string | null
          season_id: string
          week_number: number
        }
        Update: {
          created_at?: string | null
          hole_number?: number
          id?: string
          player_id?: string | null
          season_id?: string
          week_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "kp_winners_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "kp_winners_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kp_winners_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "kp_winners_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kp_winners_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kp_winners_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
        ]
      }
      leagues: {
        Row: {
          branding: Json
          config: Json
          created_at: string
          id: string
          is_active: boolean
          name: string
          slug: string
          updated_at: string
        }
        Insert: {
          branding?: Json
          config?: Json
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          branding?: Json
          config?: Json
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      manual_rounds: {
        Row: {
          course_id: string
          created_at: string | null
          created_by: string | null
          differential: number | null
          holes_played: number
          id: string
          nine_played: string | null
          notes: string | null
          player_id: string
          round_date: string
          round_type: string
          score: number
          tee_id: string
          updated_at: string | null
        }
        Insert: {
          course_id: string
          created_at?: string | null
          created_by?: string | null
          differential?: number | null
          holes_played?: number
          id?: string
          nine_played?: string | null
          notes?: string | null
          player_id: string
          round_date: string
          round_type?: string
          score: number
          tee_id: string
          updated_at?: string | null
        }
        Update: {
          course_id?: string
          created_at?: string | null
          created_by?: string | null
          differential?: number | null
          holes_played?: number
          id?: string
          nine_played?: string | null
          notes?: string | null
          player_id?: string
          round_date?: string
          round_type?: string
          score?: number
          tee_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "manual_rounds_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manual_rounds_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "manual_rounds_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manual_rounds_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "manual_rounds_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manual_rounds_tee_id_fkey"
            columns: ["tee_id"]
            isOneToOne: false
            referencedRelation: "tees"
            referencedColumns: ["id"]
          },
        ]
      }
      match_absence_notices: {
        Row: {
          created_at: string
          id: string
          note: string | null
          player_id: string
          player_match_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          note?: string | null
          player_id: string
          player_match_id: string
        }
        Update: {
          created_at?: string
          id?: string
          note?: string | null
          player_id?: string
          player_match_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_absence_notices_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "match_absence_notices_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_absence_notices_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "match_absence_notices_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_absence_notices_player_match_id_fkey"
            columns: ["player_match_id"]
            isOneToOne: false
            referencedRelation: "player_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_absence_notices_player_match_id_fkey"
            columns: ["player_match_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["id"]
          },
        ]
      }
      match_edit_history: {
        Row: {
          created_at: string | null
          edit_reason: string | null
          edited_by: string
          id: string
          match_id: string
          scores_updated: number | null
        }
        Insert: {
          created_at?: string | null
          edit_reason?: string | null
          edited_by: string
          id?: string
          match_id: string
          scores_updated?: number | null
        }
        Update: {
          created_at?: string | null
          edit_reason?: string | null
          edited_by?: string
          id?: string
          match_id?: string
          scores_updated?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "match_edit_history_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "active_matches_only"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_edit_history_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      match_edit_log: {
        Row: {
          admin_user_id: string
          edit_reason: string | null
          edit_timestamp: string | null
          id: string
          match_id: string
          new_scores: Json | null
          original_scores: Json | null
        }
        Insert: {
          admin_user_id: string
          edit_reason?: string | null
          edit_timestamp?: string | null
          id?: string
          match_id: string
          new_scores?: Json | null
          original_scores?: Json | null
        }
        Update: {
          admin_user_id?: string
          edit_reason?: string | null
          edit_timestamp?: string | null
          id?: string
          match_id?: string
          new_scores?: Json | null
          original_scores?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "match_edit_log_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "active_matches_only"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_edit_log_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      matches: {
        Row: {
          away_team_id: string | null
          away_team_score: number | null
          course: string | null
          course_id: string | null
          created_at: string | null
          date: string
          home_team_id: string | null
          home_team_score: number | null
          id: string
          is_best_ball: boolean
          is_playoff: boolean
          notes: string | null
          season_id: string
          skip_reason: string | null
          status: string
          updated_at: string | null
          week_number: number
        }
        Insert: {
          away_team_id?: string | null
          away_team_score?: number | null
          course?: string | null
          course_id?: string | null
          created_at?: string | null
          date: string
          home_team_id?: string | null
          home_team_score?: number | null
          id?: string
          is_best_ball?: boolean
          is_playoff?: boolean
          notes?: string | null
          season_id: string
          skip_reason?: string | null
          status?: string
          updated_at?: string | null
          week_number: number
        }
        Update: {
          away_team_id?: string | null
          away_team_score?: number | null
          course?: string | null
          course_id?: string | null
          created_at?: string | null
          date?: string
          home_team_id?: string | null
          home_team_score?: number | null
          id?: string
          is_best_ball?: boolean
          is_playoff?: boolean
          notes?: string | null
          season_id?: string
          skip_reason?: string | null
          status?: string
          updated_at?: string | null
          week_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_player_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_week_totals"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_actual_team_id"]
          },
          {
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_team_id"]
          },
          {
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["player_team_id"]
          },
          {
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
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
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "teams_with_players_view"
            referencedColumns: ["team_id"]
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
            referencedRelation: "nine_and_nine_player_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_week_totals"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_actual_team_id"]
          },
          {
            foreignKeyName: "matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_team_id"]
          },
          {
            foreignKeyName: "matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["player_team_id"]
          },
          {
            foreignKeyName: "matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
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
            foreignKeyName: "matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "teams_with_players_view"
            referencedColumns: ["team_id"]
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
      notification_preferences: {
        Row: {
          admin_messages: boolean
          created_at: string
          id: string
          match_reminder_hours: number
          match_reminders: boolean
          payment_reminders: boolean
          player_id: string
          player_messages: boolean
          quiet_hours_enabled: boolean
          quiet_hours_end: string | null
          quiet_hours_start: string | null
          schedule_changes: boolean
          score_updates: boolean
          signup_reminders: boolean
          tee_time_changes: boolean
          tournament_updates: boolean
          updated_at: string
        }
        Insert: {
          admin_messages?: boolean
          created_at?: string
          id?: string
          match_reminder_hours?: number
          match_reminders?: boolean
          payment_reminders?: boolean
          player_id: string
          player_messages?: boolean
          quiet_hours_enabled?: boolean
          quiet_hours_end?: string | null
          quiet_hours_start?: string | null
          schedule_changes?: boolean
          score_updates?: boolean
          signup_reminders?: boolean
          tee_time_changes?: boolean
          tournament_updates?: boolean
          updated_at?: string
        }
        Update: {
          admin_messages?: boolean
          created_at?: string
          id?: string
          match_reminder_hours?: number
          match_reminders?: boolean
          payment_reminders?: boolean
          player_id?: string
          player_messages?: boolean
          quiet_hours_enabled?: boolean
          quiet_hours_end?: string | null
          quiet_hours_start?: string | null
          schedule_changes?: boolean
          score_updates?: boolean
          signup_reminders?: boolean
          tee_time_changes?: boolean
          tournament_updates?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_preferences_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "notification_preferences_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_preferences_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "notification_preferences_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          data: Json | null
          dismissed_at: string | null
          id: string
          player_id: string | null
          priority: string
          read_at: string | null
          scheduled_for: string | null
          sent_at: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
        }
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          data?: Json | null
          dismissed_at?: string | null
          id?: string
          player_id?: string | null
          priority?: string
          read_at?: string | null
          scheduled_for?: string | null
          sent_at?: string | null
          title: string
          type?: Database["public"]["Enums"]["notification_type"]
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          data?: Json | null
          dismissed_at?: string | null
          id?: string
          player_id?: string | null
          priority?: string
          read_at?: string | null
          scheduled_for?: string | null
          sent_at?: string | null
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
        }
        Relationships: [
          {
            foreignKeyName: "notifications_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "notifications_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "notifications_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_auth_mappings: {
        Row: {
          auth_user_id: string
          created_at: string | null
          email: string | null
          id: string
          is_verified: boolean | null
          linked_at: string | null
          linked_by: string | null
          notes: string | null
          player_id: string
          updated_at: string | null
        }
        Insert: {
          auth_user_id: string
          created_at?: string | null
          email?: string | null
          id?: string
          is_verified?: boolean | null
          linked_at?: string | null
          linked_by?: string | null
          notes?: string | null
          player_id: string
          updated_at?: string | null
        }
        Update: {
          auth_user_id?: string
          created_at?: string | null
          email?: string | null
          id?: string
          is_verified?: boolean | null
          linked_at?: string | null
          linked_by?: string | null
          notes?: string | null
          player_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "player_auth_mappings_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_auth_mappings_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_auth_mappings_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_auth_mappings_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_index_history: {
        Row: {
          id: string
          index_value: number
          player_id: string
          recorded_at: string
          season_id: string
          source: string | null
          week_number: number
        }
        Insert: {
          id?: string
          index_value: number
          player_id: string
          recorded_at?: string
          season_id: string
          source?: string | null
          week_number: number
        }
        Update: {
          id?: string
          index_value?: number
          player_id?: string
          recorded_at?: string
          season_id?: string
          source?: string | null
          week_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "player_index_history_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_index_history_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_index_history_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_index_history_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_index_history_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_index_history_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
        ]
      }
      player_matches: {
        Row: {
          adjusted_gross_score: number | null
          created_at: string | null
          gross_score: number | null
          id: string
          match_id: string
          net_score: number | null
          nine_played: string
          opponent_absent: boolean
          opponent_adjusted_gross_score: number | null
          opponent_confirmed: boolean
          opponent_confirmed_at: string | null
          opponent_confirmed_by: string | null
          opponent_gross_score: number | null
          opponent_handicap: number | null
          opponent_id: string
          opponent_net_score: number | null
          opponent_points: number | null
          opponent_tee_id: string | null
          player_absent: boolean
          player_confirmed: boolean
          player_confirmed_at: string | null
          player_confirmed_by: string | null
          player_handicap: number | null
          player_id: string
          player_tee_id: string | null
          points: number
          position: number | null
          scorecard_image_url: string | null
          status: string | null
          tee_time: string | null
          updated_at: string | null
        }
        Insert: {
          adjusted_gross_score?: number | null
          created_at?: string | null
          gross_score?: number | null
          id?: string
          match_id: string
          net_score?: number | null
          nine_played: string
          opponent_absent?: boolean
          opponent_adjusted_gross_score?: number | null
          opponent_confirmed?: boolean
          opponent_confirmed_at?: string | null
          opponent_confirmed_by?: string | null
          opponent_gross_score?: number | null
          opponent_handicap?: number | null
          opponent_id: string
          opponent_net_score?: number | null
          opponent_points?: number | null
          opponent_tee_id?: string | null
          player_absent?: boolean
          player_confirmed?: boolean
          player_confirmed_at?: string | null
          player_confirmed_by?: string | null
          player_handicap?: number | null
          player_id: string
          player_tee_id?: string | null
          points?: number
          position?: number | null
          scorecard_image_url?: string | null
          status?: string | null
          tee_time?: string | null
          updated_at?: string | null
        }
        Update: {
          adjusted_gross_score?: number | null
          created_at?: string | null
          gross_score?: number | null
          id?: string
          match_id?: string
          net_score?: number | null
          nine_played?: string
          opponent_absent?: boolean
          opponent_adjusted_gross_score?: number | null
          opponent_confirmed?: boolean
          opponent_confirmed_at?: string | null
          opponent_confirmed_by?: string | null
          opponent_gross_score?: number | null
          opponent_handicap?: number | null
          opponent_id?: string
          opponent_net_score?: number | null
          opponent_points?: number | null
          opponent_tee_id?: string | null
          player_absent?: boolean
          player_confirmed?: boolean
          player_confirmed_at?: string | null
          player_confirmed_by?: string | null
          player_handicap?: number | null
          player_id?: string
          player_tee_id?: string | null
          points?: number
          position?: number | null
          scorecard_image_url?: string | null
          status?: string | null
          tee_time?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "player_matches_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "active_matches_only"
            referencedColumns: ["id"]
          },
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
            referencedRelation: "linked_players"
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
            foreignKeyName: "player_matches_opponent_id_fkey"
            columns: ["opponent_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_matches_opponent_tee_id_fkey"
            columns: ["opponent_tee_id"]
            isOneToOne: false
            referencedRelation: "tees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_matches_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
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
            foreignKeyName: "player_matches_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_matches_player_tee_id_fkey"
            columns: ["player_tee_id"]
            isOneToOne: false
            referencedRelation: "tees"
            referencedColumns: ["id"]
          },
        ]
      }
      player_merge_audit: {
        Row: {
          auth_action: Json | null
          created_at: string
          field_overrides: Json
          id: string
          notes: string | null
          performed_by: string | null
          source_player_id: string
          source_player_snapshot: Json
          table_counts: Json
          target_player_id: string
          target_player_snapshot: Json
        }
        Insert: {
          auth_action?: Json | null
          created_at?: string
          field_overrides?: Json
          id?: string
          notes?: string | null
          performed_by?: string | null
          source_player_id: string
          source_player_snapshot: Json
          table_counts?: Json
          target_player_id: string
          target_player_snapshot: Json
        }
        Update: {
          auth_action?: Json | null
          created_at?: string
          field_overrides?: Json
          id?: string
          notes?: string | null
          performed_by?: string | null
          source_player_id?: string
          source_player_snapshot?: Json
          table_counts?: Json
          target_player_id?: string
          target_player_snapshot?: Json
        }
        Relationships: []
      }
      player_round_entries: {
        Row: {
          created_at: string
          division_id: string | null
          division_place: number | null
          division_points: number | null
          finalized_at: string | null
          gross_score: number | null
          handicap_used: number | null
          id: string
          match_id: string | null
          match_points: number | null
          net_score: number | null
          opponent_id: string | null
          played_on: string | null
          player_id: string
          player_match_id: string | null
          season_id: string
          status: string
          tee_id: string | null
          updated_at: string
          week_number: number
          weekly_score: number | null
        }
        Insert: {
          created_at?: string
          division_id?: string | null
          division_place?: number | null
          division_points?: number | null
          finalized_at?: string | null
          gross_score?: number | null
          handicap_used?: number | null
          id?: string
          match_id?: string | null
          match_points?: number | null
          net_score?: number | null
          opponent_id?: string | null
          played_on?: string | null
          player_id: string
          player_match_id?: string | null
          season_id: string
          status: string
          tee_id?: string | null
          updated_at?: string
          week_number: number
          weekly_score?: number | null
        }
        Update: {
          created_at?: string
          division_id?: string | null
          division_place?: number | null
          division_points?: number | null
          finalized_at?: string | null
          gross_score?: number | null
          handicap_used?: number | null
          id?: string
          match_id?: string | null
          match_points?: number | null
          net_score?: number | null
          opponent_id?: string | null
          played_on?: string | null
          player_id?: string
          player_match_id?: string | null
          season_id?: string
          status?: string
          tee_id?: string | null
          updated_at?: string
          week_number?: number
          weekly_score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "player_round_entries_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "season_divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_round_entries_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "active_matches_only"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_round_entries_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_round_entries_opponent_id_fkey"
            columns: ["opponent_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_round_entries_opponent_id_fkey"
            columns: ["opponent_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_round_entries_opponent_id_fkey"
            columns: ["opponent_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_round_entries_opponent_id_fkey"
            columns: ["opponent_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_round_entries_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_round_entries_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_round_entries_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_round_entries_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_round_entries_player_match_id_fkey"
            columns: ["player_match_id"]
            isOneToOne: false
            referencedRelation: "player_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_round_entries_player_match_id_fkey"
            columns: ["player_match_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_round_entries_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_round_entries_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
          {
            foreignKeyName: "player_round_entries_tee_id_fkey"
            columns: ["tee_id"]
            isOneToOne: false
            referencedRelation: "tees"
            referencedColumns: ["id"]
          },
        ]
      }
      player_season_recap: {
        Row: {
          avg_gross: number | null
          avg_net: number | null
          best_differentials: Json | null
          created_at: string
          division: string | null
          ending_index: number | null
          final_rank_by_position: number | null
          final_rank_overall: number | null
          first_half_absences: number | null
          first_half_matches_played: number | null
          first_half_points: number | null
          forfeits: number
          high_points_in_match: number | null
          id: string
          index_performance_ratio: number | null
          last_tournament_scores: Json | null
          last20: Json | null
          losses: number
          low_gross: number | null
          low_net: number | null
          matches_played: number
          notes: string | null
          player_id: string
          player_name: string
          points_per_match: number | null
          position: number | null
          season_id: string
          second_half_absences: number | null
          second_half_matches_played: number | null
          second_half_points: number | null
          starting_index: number | null
          team_id: string | null
          team_name: string | null
          ties: number
          total_points: number
          tournament_avg_gross: number | null
          tournament_avg_net: number | null
          tournament_best_diff: number | null
          tournament_index: number | null
          tournament_low_gross: number | null
          tournament_low_net: number | null
          tournament_rounds_played: number
          tournament_season_scores: Json | null
          updated_at: string
          wins: number
        }
        Insert: {
          avg_gross?: number | null
          avg_net?: number | null
          best_differentials?: Json | null
          created_at?: string
          division?: string | null
          ending_index?: number | null
          final_rank_by_position?: number | null
          final_rank_overall?: number | null
          first_half_absences?: number | null
          first_half_matches_played?: number | null
          first_half_points?: number | null
          forfeits?: number
          high_points_in_match?: number | null
          id?: string
          index_performance_ratio?: number | null
          last_tournament_scores?: Json | null
          last20?: Json | null
          losses?: number
          low_gross?: number | null
          low_net?: number | null
          matches_played?: number
          notes?: string | null
          player_id: string
          player_name: string
          points_per_match?: number | null
          position?: number | null
          season_id: string
          second_half_absences?: number | null
          second_half_matches_played?: number | null
          second_half_points?: number | null
          starting_index?: number | null
          team_id?: string | null
          team_name?: string | null
          ties?: number
          total_points?: number
          tournament_avg_gross?: number | null
          tournament_avg_net?: number | null
          tournament_best_diff?: number | null
          tournament_index?: number | null
          tournament_low_gross?: number | null
          tournament_low_net?: number | null
          tournament_rounds_played?: number
          tournament_season_scores?: Json | null
          updated_at?: string
          wins?: number
        }
        Update: {
          avg_gross?: number | null
          avg_net?: number | null
          best_differentials?: Json | null
          created_at?: string
          division?: string | null
          ending_index?: number | null
          final_rank_by_position?: number | null
          final_rank_overall?: number | null
          first_half_absences?: number | null
          first_half_matches_played?: number | null
          first_half_points?: number | null
          forfeits?: number
          high_points_in_match?: number | null
          id?: string
          index_performance_ratio?: number | null
          last_tournament_scores?: Json | null
          last20?: Json | null
          losses?: number
          low_gross?: number | null
          low_net?: number | null
          matches_played?: number
          notes?: string | null
          player_id?: string
          player_name?: string
          points_per_match?: number | null
          position?: number | null
          season_id?: string
          second_half_absences?: number | null
          second_half_matches_played?: number | null
          second_half_points?: number | null
          starting_index?: number | null
          team_id?: string | null
          team_name?: string | null
          ties?: number
          total_points?: number
          tournament_avg_gross?: number | null
          tournament_avg_net?: number | null
          tournament_best_diff?: number | null
          tournament_index?: number | null
          tournament_low_gross?: number | null
          tournament_low_net?: number | null
          tournament_rounds_played?: number
          tournament_season_scores?: Json | null
          updated_at?: string
          wins?: number
        }
        Relationships: [
          {
            foreignKeyName: "player_season_recap_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_season_recap_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_season_recap_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_season_recap_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_season_recap_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_season_recap_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
          {
            foreignKeyName: "player_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_player_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "player_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "player_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_week_totals"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "player_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_actual_team_id"]
          },
          {
            foreignKeyName: "player_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_team_id"]
          },
          {
            foreignKeyName: "player_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["player_team_id"]
          },
          {
            foreignKeyName: "player_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "player_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "player_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "player_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams_with_players_view"
            referencedColumns: ["team_id"]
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
            referencedRelation: "linked_players"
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
            foreignKeyName: "player_season_statistics_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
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
            referencedRelation: "nine_and_nine_player_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "player_season_statistics_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "player_season_statistics_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_week_totals"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "player_season_statistics_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_actual_team_id"]
          },
          {
            foreignKeyName: "player_season_statistics_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_team_id"]
          },
          {
            foreignKeyName: "player_season_statistics_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["player_team_id"]
          },
          {
            foreignKeyName: "player_season_statistics_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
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
          {
            foreignKeyName: "player_season_statistics_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams_with_players_view"
            referencedColumns: ["team_id"]
          },
        ]
      }
      player_season_tee_preferences: {
        Row: {
          created_at: string | null
          id: string
          is_locked: boolean | null
          player_id: string
          preferred_position_group: number | null
          preferred_tee_id: string | null
          preferred_tee_name: string | null
          season_id: string
          updated_at: string | null
          use_age_adjusted_tee: boolean | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_locked?: boolean | null
          player_id: string
          preferred_position_group?: number | null
          preferred_tee_id?: string | null
          preferred_tee_name?: string | null
          season_id: string
          updated_at?: string | null
          use_age_adjusted_tee?: boolean | null
        }
        Update: {
          created_at?: string | null
          id?: string
          is_locked?: boolean | null
          player_id?: string
          preferred_position_group?: number | null
          preferred_tee_id?: string | null
          preferred_tee_name?: string | null
          season_id?: string
          updated_at?: string | null
          use_age_adjusted_tee?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "player_season_tee_preferences_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_season_tee_preferences_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_season_tee_preferences_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_season_tee_preferences_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_season_tee_preferences_preferred_tee_id_fkey"
            columns: ["preferred_tee_id"]
            isOneToOne: false
            referencedRelation: "tees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_season_tee_preferences_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_season_tee_preferences_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
        ]
      }
      player_side_games: {
        Row: {
          amount_paid: number | null
          created_at: string
          has_paid: boolean | null
          in_kp_game: boolean
          in_pot_game: boolean
          player_id: string
          season_id: string
          updated_at: string
        }
        Insert: {
          amount_paid?: number | null
          created_at?: string
          has_paid?: boolean | null
          in_kp_game?: boolean
          in_pot_game?: boolean
          player_id: string
          season_id: string
          updated_at?: string
        }
        Update: {
          amount_paid?: number | null
          created_at?: string
          has_paid?: boolean | null
          in_kp_game?: boolean
          in_pot_game?: boolean
          player_id?: string
          season_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_player_side_games_season"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_player_side_games_season"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
          {
            foreignKeyName: "player_side_games_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_side_games_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_side_games_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_side_games_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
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
            referencedRelation: "linked_players"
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
          {
            foreignKeyName: "player_statistics_base_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
        ]
      }
      players: {
        Row: {
          created_at: string | null
          date_of_birth: string | null
          discord_handle: string | null
          email: string
          first_name: string | null
          handicap_index: number | null
          id: string
          index: number
          is_active: boolean
          last_name: string | null
          manual_starting_index: number | null
          name: string
          phone: string | null
          profile_photo_url: string | null
          skipped_years: number[]
          tee_time_preference: string | null
          tee_time_preference_note: string | null
          updated_at: string | null
          year_joined: number | null
          years_active: number | null
        }
        Insert: {
          created_at?: string | null
          date_of_birth?: string | null
          discord_handle?: string | null
          email: string
          first_name?: string | null
          handicap_index?: number | null
          id?: string
          index: number
          is_active?: boolean
          last_name?: string | null
          manual_starting_index?: number | null
          name: string
          phone?: string | null
          profile_photo_url?: string | null
          skipped_years?: number[]
          tee_time_preference?: string | null
          tee_time_preference_note?: string | null
          updated_at?: string | null
          year_joined?: number | null
          years_active?: number | null
        }
        Update: {
          created_at?: string | null
          date_of_birth?: string | null
          discord_handle?: string | null
          email?: string
          first_name?: string | null
          handicap_index?: number | null
          id?: string
          index?: number
          is_active?: boolean
          last_name?: string | null
          manual_starting_index?: number | null
          name?: string
          phone?: string | null
          profile_photo_url?: string | null
          skipped_years?: number[]
          tee_time_preference?: string | null
          tee_time_preference_note?: string | null
          updated_at?: string | null
          year_joined?: number | null
          years_active?: number | null
        }
        Relationships: []
      }
      playoff_seed_overrides: {
        Row: {
          half: string
          rank: number
          season_id: string
          team_id: string
        }
        Insert: {
          half: string
          rank: number
          season_id: string
          team_id: string
        }
        Update: {
          half?: string
          rank?: number
          season_id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "playoff_seed_overrides_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "playoff_seed_overrides_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
          {
            foreignKeyName: "playoff_seed_overrides_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_player_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "playoff_seed_overrides_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "playoff_seed_overrides_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_week_totals"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "playoff_seed_overrides_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_actual_team_id"]
          },
          {
            foreignKeyName: "playoff_seed_overrides_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_team_id"]
          },
          {
            foreignKeyName: "playoff_seed_overrides_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["player_team_id"]
          },
          {
            foreignKeyName: "playoff_seed_overrides_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "playoff_seed_overrides_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "playoff_seed_overrides_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "playoff_seed_overrides_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "playoff_seed_overrides_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams_with_players_view"
            referencedColumns: ["team_id"]
          },
        ]
      }
      push_tokens: {
        Row: {
          created_at: string
          device_name: string | null
          id: string
          is_active: boolean
          last_used_at: string | null
          platform: string
          player_id: string
          token: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          device_name?: string | null
          id?: string
          is_active?: boolean
          last_used_at?: string | null
          platform: string
          player_id: string
          token: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          device_name?: string | null
          id?: string
          is_active?: boolean
          last_used_at?: string | null
          platform?: string
          player_id?: string
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_tokens_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "push_tokens_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_tokens_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "push_tokens_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
        ]
      }
      scores: {
        Row: {
          created_at: string | null
          id: string
          match_id: string | null
          o_hole1: number | null
          o_hole2: number | null
          o_hole3: number | null
          o_hole4: number | null
          o_hole5: number | null
          o_hole6: number | null
          o_hole7: number | null
          o_hole8: number | null
          o_hole9: number | null
          p_hole1: number | null
          p_hole2: number | null
          p_hole3: number | null
          p_hole4: number | null
          p_hole5: number | null
          p_hole6: number | null
          p_hole7: number | null
          p_hole8: number | null
          p_hole9: number | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id: string
          match_id?: string | null
          o_hole1?: number | null
          o_hole2?: number | null
          o_hole3?: number | null
          o_hole4?: number | null
          o_hole5?: number | null
          o_hole6?: number | null
          o_hole7?: number | null
          o_hole8?: number | null
          o_hole9?: number | null
          p_hole1?: number | null
          p_hole2?: number | null
          p_hole3?: number | null
          p_hole4?: number | null
          p_hole5?: number | null
          p_hole6?: number | null
          p_hole7?: number | null
          p_hole8?: number | null
          p_hole9?: number | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          match_id?: string | null
          o_hole1?: number | null
          o_hole2?: number | null
          o_hole3?: number | null
          o_hole4?: number | null
          o_hole5?: number | null
          o_hole6?: number | null
          o_hole7?: number | null
          o_hole8?: number | null
          o_hole9?: number | null
          p_hole1?: number | null
          p_hole2?: number | null
          p_hole3?: number | null
          p_hole4?: number | null
          p_hole5?: number | null
          p_hole6?: number | null
          p_hole7?: number | null
          p_hole8?: number | null
          p_hole9?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scores_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "player_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scores_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "player_matches_extended"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scores_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "active_matches_only"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scores_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      season_division_players: {
        Row: {
          created_at: string
          division_id: string
          player_id: string
          season_id: string
        }
        Insert: {
          created_at?: string
          division_id: string
          player_id: string
          season_id: string
        }
        Update: {
          created_at?: string
          division_id?: string
          player_id?: string
          season_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "season_division_players_division_id_season_id_fkey"
            columns: ["division_id", "season_id"]
            isOneToOne: false
            referencedRelation: "season_divisions"
            referencedColumns: ["id", "season_id"]
          },
          {
            foreignKeyName: "season_division_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "season_division_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "season_division_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "season_division_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
        ]
      }
      season_divisions: {
        Row: {
          created_at: string
          division_number: number
          id: string
          name: string | null
          season_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          division_number: number
          id?: string
          name?: string | null
          season_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          division_number?: number
          id?: string
          name?: string | null
          season_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "season_divisions_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "season_divisions_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
        ]
      }
      season_signups: {
        Row: {
          amount_paid: number
          created_at: string
          id: string
          paid_in_full: boolean
          player_id: string
          season_id: string
          signed_up_at: string
          updated_at: string
        }
        Insert: {
          amount_paid?: number
          created_at?: string
          id?: string
          paid_in_full?: boolean
          player_id: string
          season_id: string
          signed_up_at?: string
          updated_at?: string
        }
        Update: {
          amount_paid?: number
          created_at?: string
          id?: string
          paid_in_full?: boolean
          player_id?: string
          season_id?: string
          signed_up_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "season_signups_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "season_signups_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "season_signups_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "season_signups_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "season_signups_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "season_signups_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
        ]
      }
      season_tee_age_overrides: {
        Row: {
          course_id: string
          created_at: string
          id: string
          min_age: number
          priority: number
          season_id: string
          tee_id: string
          updated_at: string
        }
        Insert: {
          course_id: string
          created_at?: string
          id?: string
          min_age: number
          priority?: number
          season_id: string
          tee_id: string
          updated_at?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: string
          min_age?: number
          priority?: number
          season_id?: string
          tee_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "season_tee_age_overrides_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "season_tee_age_overrides_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "season_tee_age_overrides_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
          {
            foreignKeyName: "season_tee_age_overrides_tee_id_fkey"
            columns: ["tee_id"]
            isOneToOne: false
            referencedRelation: "tees"
            referencedColumns: ["id"]
          },
        ]
      }
      season_tee_mappings: {
        Row: {
          course_id: string | null
          created_at: string | null
          id: string
          position_group: number | null
          season_id: string | null
          tee_id: string | null
          updated_at: string | null
        }
        Insert: {
          course_id?: string | null
          created_at?: string | null
          id?: string
          position_group?: number | null
          season_id?: string | null
          tee_id?: string | null
          updated_at?: string | null
        }
        Update: {
          course_id?: string | null
          created_at?: string | null
          id?: string
          position_group?: number | null
          season_id?: string | null
          tee_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "season_tee_mappings_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "season_tee_mappings_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "season_tee_mappings_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
          {
            foreignKeyName: "season_tee_mappings_tee_id_fkey"
            columns: ["tee_id"]
            isOneToOne: false
            referencedRelation: "tees"
            referencedColumns: ["id"]
          },
        ]
      }
      seasons: {
        Row: {
          created_at: string | null
          created_by: string | null
          creator: string | null
          end_date: string
          finalized_at: string | null
          handicap_count_solo_rounds: boolean
          handicap_match_weight: number
          handicap_tournament_best_n: number | null
          handicap_tournament_last_m: number | null
          handicap_tournament_weight: number
          id: string
          index_performance_constant: number
          is_active: boolean | null
          kp_game_fee: number
          name: string
          playoff_start_week: number | null
          pot_game_fee: number
          pot_game_gross_exclude: number
          scoring_version: string
          season_type: string
          split_week_number: number | null
          start_date: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          creator?: string | null
          end_date: string
          finalized_at?: string | null
          handicap_count_solo_rounds?: boolean
          handicap_match_weight?: number
          handicap_tournament_best_n?: number | null
          handicap_tournament_last_m?: number | null
          handicap_tournament_weight?: number
          id?: string
          index_performance_constant?: number
          is_active?: boolean | null
          kp_game_fee?: number
          name: string
          playoff_start_week?: number | null
          pot_game_fee?: number
          pot_game_gross_exclude?: number
          scoring_version?: string
          season_type?: string
          split_week_number?: number | null
          start_date: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          creator?: string | null
          end_date?: string
          finalized_at?: string | null
          handicap_count_solo_rounds?: boolean
          handicap_match_weight?: number
          handicap_tournament_best_n?: number | null
          handicap_tournament_last_m?: number | null
          handicap_tournament_weight?: number
          id?: string
          index_performance_constant?: number
          is_active?: boolean | null
          kp_game_fee?: number
          name?: string
          playoff_start_week?: number | null
          pot_game_fee?: number
          pot_game_gross_exclude?: number
          scoring_version?: string
          season_type?: string
          split_week_number?: number | null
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
            referencedRelation: "linked_players"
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
            foreignKeyName: "team_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_player_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_week_totals"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_actual_team_id"]
          },
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_team_id"]
          },
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["player_team_id"]
          },
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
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
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams_with_players_view"
            referencedColumns: ["team_id"]
          },
        ]
      }
      team_season_recap: {
        Row: {
          average_points: number | null
          created_at: string
          division: string | null
          final_rank: number | null
          first_half_matches_played: number | null
          first_half_points: number | null
          id: string
          matches_played: number
          matches_won: number
          notes: string | null
          points_against: number | null
          points_for: number | null
          roster: Json
          season_id: string
          second_half_matches_played: number | null
          second_half_points: number | null
          team_id: string
          team_name: string
          tiebreaker_info: string | null
          total_points: number
          updated_at: string
        }
        Insert: {
          average_points?: number | null
          created_at?: string
          division?: string | null
          final_rank?: number | null
          first_half_matches_played?: number | null
          first_half_points?: number | null
          id?: string
          matches_played?: number
          matches_won?: number
          notes?: string | null
          points_against?: number | null
          points_for?: number | null
          roster?: Json
          season_id: string
          second_half_matches_played?: number | null
          second_half_points?: number | null
          team_id: string
          team_name: string
          tiebreaker_info?: string | null
          total_points?: number
          updated_at?: string
        }
        Update: {
          average_points?: number | null
          created_at?: string
          division?: string | null
          final_rank?: number | null
          first_half_matches_played?: number | null
          first_half_points?: number | null
          id?: string
          matches_played?: number
          matches_won?: number
          notes?: string | null
          points_against?: number | null
          points_for?: number | null
          roster?: Json
          season_id?: string
          second_half_matches_played?: number | null
          second_half_points?: number | null
          team_id?: string
          team_name?: string
          tiebreaker_info?: string | null
          total_points?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_season_recap_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_season_recap_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
          {
            foreignKeyName: "team_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_player_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_week_totals"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_actual_team_id"]
          },
          {
            foreignKeyName: "team_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_team_id"]
          },
          {
            foreignKeyName: "team_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["player_team_id"]
          },
          {
            foreignKeyName: "team_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams_with_players_view"
            referencedColumns: ["team_id"]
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
          back_nine_rating: number | null
          back_nine_slope: number | null
          course_id: string
          created_at: string | null
          front_nine_rating: number | null
          front_nine_slope: number | null
          gender: string | null
          id: string
          name: string
          par_back: number | null
          par_front: number | null
          par_total: number | null
          rating: number
          slope: number
          updated_at: string | null
        }
        Insert: {
          back_nine_rating?: number | null
          back_nine_slope?: number | null
          course_id: string
          created_at?: string | null
          front_nine_rating?: number | null
          front_nine_slope?: number | null
          gender?: string | null
          id?: string
          name: string
          par_back?: number | null
          par_front?: number | null
          par_total?: number | null
          rating: number
          slope: number
          updated_at?: string | null
        }
        Update: {
          back_nine_rating?: number | null
          back_nine_slope?: number | null
          course_id?: string
          created_at?: string | null
          front_nine_rating?: number | null
          front_nine_slope?: number | null
          gender?: string | null
          id?: string
          name?: string
          par_back?: number | null
          par_front?: number | null
          par_total?: number | null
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
      tournament_days: {
        Row: {
          course_id: string | null
          created_at: string
          date: string | null
          day_number: number
          id: string
          sessions_count: number
          tournament_id: string
          updated_at: string
        }
        Insert: {
          course_id?: string | null
          created_at?: string
          date?: string | null
          day_number: number
          id?: string
          sessions_count?: number
          tournament_id: string
          updated_at?: string
        }
        Update: {
          course_id?: string | null
          created_at?: string
          date?: string | null
          day_number?: number
          id?: string
          sessions_count?: number
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_days_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_days_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_declines: {
        Row: {
          created_at: string
          declined_at: string
          id: string
          player_id: string
          reason: string | null
          tournament_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          declined_at?: string
          id?: string
          player_id: string
          reason?: string | null
          tournament_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          declined_at?: string
          id?: string
          player_id?: string
          reason?: string | null
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_declines_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_declines_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_declines_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_declines_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_declines_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_draft_picks: {
        Row: {
          bucket: string | null
          draft_id: string
          draft_player_id: string | null
          id: string
          is_ghost: boolean
          pick_number: number
          picked_at: string | null
          player_id: string | null
          round_number: number
          team_id: string
        }
        Insert: {
          bucket?: string | null
          draft_id: string
          draft_player_id?: string | null
          id?: string
          is_ghost?: boolean
          pick_number: number
          picked_at?: string | null
          player_id?: string | null
          round_number: number
          team_id: string
        }
        Update: {
          bucket?: string | null
          draft_id?: string
          draft_player_id?: string | null
          id?: string
          is_ghost?: boolean
          pick_number?: number
          picked_at?: string | null
          player_id?: string | null
          round_number?: number
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_draft_picks_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "tournament_drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_draft_picks_draft_player_id_fkey"
            columns: ["draft_player_id"]
            isOneToOne: false
            referencedRelation: "tournament_draft_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_draft_picks_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_draft_picks_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_draft_picks_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_draft_picks_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_draft_picks_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_draft_players: {
        Row: {
          bucket: string
          draft_id: string
          ghost_player_id: string | null
          id: string
          is_ghost: boolean
          is_picked: boolean
          player_id: string | null
          player_index: number | null
          team_id: string | null
        }
        Insert: {
          bucket: string
          draft_id: string
          ghost_player_id?: string | null
          id?: string
          is_ghost?: boolean
          is_picked?: boolean
          player_id?: string | null
          player_index?: number | null
          team_id?: string | null
        }
        Update: {
          bucket?: string
          draft_id?: string
          ghost_player_id?: string | null
          id?: string
          is_ghost?: boolean
          is_picked?: boolean
          player_id?: string | null
          player_index?: number | null
          team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_draft_players_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "tournament_drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_draft_players_ghost_player_id_fkey"
            columns: ["ghost_player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_draft_players_ghost_player_id_fkey"
            columns: ["ghost_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_draft_players_ghost_player_id_fkey"
            columns: ["ghost_player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_draft_players_ghost_player_id_fkey"
            columns: ["ghost_player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_draft_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_draft_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_draft_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_draft_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_draft_players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_drafts: {
        Row: {
          created_at: string
          current_pick_number: number
          id: string
          status: string
          team_count: number
          tournament_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          current_pick_number?: number
          id?: string
          status?: string
          team_count: number
          tournament_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          current_pick_number?: number
          id?: string
          status?: string
          team_count?: number
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_drafts_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: true
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_hole_scores: {
        Row: {
          created_at: string
          gross_score: number | null
          hole_number: number
          id: string
          is_team_score: boolean | null
          net_score: number | null
          player_id: string
          session_match_id: string | null
          strokes_received: number | null
          team_id: string | null
          team_side: string | null
          tournament_id: string
          tournament_player_id: string | null
          tournament_round_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          gross_score?: number | null
          hole_number: number
          id?: string
          is_team_score?: boolean | null
          net_score?: number | null
          player_id: string
          session_match_id?: string | null
          strokes_received?: number | null
          team_id?: string | null
          team_side?: string | null
          tournament_id: string
          tournament_player_id?: string | null
          tournament_round_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          gross_score?: number | null
          hole_number?: number
          id?: string
          is_team_score?: boolean | null
          net_score?: number | null
          player_id?: string
          session_match_id?: string | null
          strokes_received?: number | null
          team_id?: string | null
          team_side?: string | null
          tournament_id?: string
          tournament_player_id?: string | null
          tournament_round_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_hole_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_hole_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_hole_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_hole_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_hole_scores_session_match_id_fkey"
            columns: ["session_match_id"]
            isOneToOne: false
            referencedRelation: "tournament_session_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_hole_scores_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_hole_scores_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_hole_scores_tournament_player_id_fkey"
            columns: ["tournament_player_id"]
            isOneToOne: false
            referencedRelation: "tournament_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_hole_scores_tournament_round_id_fkey"
            columns: ["tournament_round_id"]
            isOneToOne: false
            referencedRelation: "tournament_rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_individual_configs: {
        Row: {
          created_at: string
          cut_line: number | null
          handicap_adjustment_rule: string | null
          hole_count: string | null
          max_handicap: number | null
          nine_hole_selection: string | null
          notes: string | null
          scramble_percentages: Json | null
          tee_time_interval_minutes: number | null
          tournament_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          cut_line?: number | null
          handicap_adjustment_rule?: string | null
          hole_count?: string | null
          max_handicap?: number | null
          nine_hole_selection?: string | null
          notes?: string | null
          scramble_percentages?: Json | null
          tee_time_interval_minutes?: number | null
          tournament_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          cut_line?: number | null
          handicap_adjustment_rule?: string | null
          hole_count?: string | null
          max_handicap?: number | null
          nine_hole_selection?: string | null
          notes?: string | null
          scramble_percentages?: Json | null
          tee_time_interval_minutes?: number | null
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_individual_configs_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: true
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_match_results: {
        Row: {
          away_confirmed_at: string | null
          away_confirmed_by: string | null
          away_team_gross: number | null
          away_team_handicap: number | null
          away_team_id: string
          away_team_net: number | null
          away_team_points: number
          completed_at: string | null
          created_at: string
          handicap_format: string
          home_confirmed_at: string | null
          home_confirmed_by: string | null
          home_team_gross: number | null
          home_team_handicap: number | null
          home_team_id: string
          home_team_net: number | null
          home_team_points: number
          id: string
          match_format: string
          metadata: Json | null
          notes: string | null
          points_available: number
          session_match_id: string
          status: string
          tournament_id: string
          updated_at: string
          winning_team_id: string | null
        }
        Insert: {
          away_confirmed_at?: string | null
          away_confirmed_by?: string | null
          away_team_gross?: number | null
          away_team_handicap?: number | null
          away_team_id: string
          away_team_net?: number | null
          away_team_points?: number
          completed_at?: string | null
          created_at?: string
          handicap_format: string
          home_confirmed_at?: string | null
          home_confirmed_by?: string | null
          home_team_gross?: number | null
          home_team_handicap?: number | null
          home_team_id: string
          home_team_net?: number | null
          home_team_points?: number
          id?: string
          match_format: string
          metadata?: Json | null
          notes?: string | null
          points_available?: number
          session_match_id: string
          status?: string
          tournament_id: string
          updated_at?: string
          winning_team_id?: string | null
        }
        Update: {
          away_confirmed_at?: string | null
          away_confirmed_by?: string | null
          away_team_gross?: number | null
          away_team_handicap?: number | null
          away_team_id?: string
          away_team_net?: number | null
          away_team_points?: number
          completed_at?: string | null
          created_at?: string
          handicap_format?: string
          home_confirmed_at?: string | null
          home_confirmed_by?: string | null
          home_team_gross?: number | null
          home_team_handicap?: number | null
          home_team_id?: string
          home_team_net?: number | null
          home_team_points?: number
          id?: string
          match_format?: string
          metadata?: Json | null
          notes?: string | null
          points_available?: number
          session_match_id?: string
          status?: string
          tournament_id?: string
          updated_at?: string
          winning_team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_match_results_away_confirmed_by_fkey"
            columns: ["away_confirmed_by"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_match_results_away_confirmed_by_fkey"
            columns: ["away_confirmed_by"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_match_results_away_confirmed_by_fkey"
            columns: ["away_confirmed_by"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_match_results_away_confirmed_by_fkey"
            columns: ["away_confirmed_by"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_match_results_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_match_results_home_confirmed_by_fkey"
            columns: ["home_confirmed_by"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_match_results_home_confirmed_by_fkey"
            columns: ["home_confirmed_by"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_match_results_home_confirmed_by_fkey"
            columns: ["home_confirmed_by"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_match_results_home_confirmed_by_fkey"
            columns: ["home_confirmed_by"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_match_results_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_match_results_session_match_id_fkey"
            columns: ["session_match_id"]
            isOneToOne: true
            referencedRelation: "tournament_session_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_match_results_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_match_results_winning_team_id_fkey"
            columns: ["winning_team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_player_match_scores: {
        Row: {
          adjusted_handicap: number | null
          adjustment_percentage: number | null
          course_handicap: number | null
          created_at: string
          gross_total: number | null
          handicap_index: number | null
          id: string
          net_total: number | null
          player_id: string
          points_earned: number | null
          session_match_id: string
          team_id: string | null
          team_side: string
          tee_id: string | null
          tee_name: string | null
          tee_rating: number | null
          tee_slope: number | null
          tournament_id: string
          tournament_player_id: string | null
          updated_at: string
        }
        Insert: {
          adjusted_handicap?: number | null
          adjustment_percentage?: number | null
          course_handicap?: number | null
          created_at?: string
          gross_total?: number | null
          handicap_index?: number | null
          id?: string
          net_total?: number | null
          player_id: string
          points_earned?: number | null
          session_match_id: string
          team_id?: string | null
          team_side: string
          tee_id?: string | null
          tee_name?: string | null
          tee_rating?: number | null
          tee_slope?: number | null
          tournament_id: string
          tournament_player_id?: string | null
          updated_at?: string
        }
        Update: {
          adjusted_handicap?: number | null
          adjustment_percentage?: number | null
          course_handicap?: number | null
          created_at?: string
          gross_total?: number | null
          handicap_index?: number | null
          id?: string
          net_total?: number | null
          player_id?: string
          points_earned?: number | null
          session_match_id?: string
          team_id?: string | null
          team_side?: string
          tee_id?: string | null
          tee_name?: string | null
          tee_rating?: number | null
          tee_slope?: number | null
          tournament_id?: string
          tournament_player_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_player_match_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_player_match_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_player_match_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_player_match_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_player_match_scores_session_match_id_fkey"
            columns: ["session_match_id"]
            isOneToOne: false
            referencedRelation: "tournament_session_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_player_match_scores_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_player_match_scores_tee_id_fkey"
            columns: ["tee_id"]
            isOneToOne: false
            referencedRelation: "tees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_player_match_scores_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_player_match_scores_tournament_player_id_fkey"
            columns: ["tournament_player_id"]
            isOneToOne: false
            referencedRelation: "tournament_players"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_player_points: {
        Row: {
          created_at: string
          id: string
          metadata: Json
          player_id: string
          points: number
          points_source: string
          session_match_id: string | null
          team_id: string | null
          tournament_id: string
          tournament_session_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          metadata?: Json
          player_id: string
          points?: number
          points_source?: string
          session_match_id?: string | null
          team_id?: string | null
          tournament_id: string
          tournament_session_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          metadata?: Json
          player_id?: string
          points?: number
          points_source?: string
          session_match_id?: string | null
          team_id?: string | null
          tournament_id?: string
          tournament_session_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_player_points_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_player_points_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_player_points_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_player_points_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_player_points_session_match_id_fkey"
            columns: ["session_match_id"]
            isOneToOne: false
            referencedRelation: "tournament_session_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_player_points_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_player_points_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_player_points_tournament_session_id_fkey"
            columns: ["tournament_session_id"]
            isOneToOne: false
            referencedRelation: "tournament_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_players: {
        Row: {
          best_ball_team_id: number | null
          created_at: string | null
          ghost_for_team_id: string | null
          id: string
          index_override: number | null
          is_active: boolean
          player_id: string
          position: number | null
          team_id: string | null
          tee_id: string | null
          total_score: number | null
          tournament_id: string
          updated_at: string | null
        }
        Insert: {
          best_ball_team_id?: number | null
          created_at?: string | null
          ghost_for_team_id?: string | null
          id?: string
          index_override?: number | null
          is_active?: boolean
          player_id: string
          position?: number | null
          team_id?: string | null
          tee_id?: string | null
          total_score?: number | null
          tournament_id: string
          updated_at?: string | null
        }
        Update: {
          best_ball_team_id?: number | null
          created_at?: string | null
          ghost_for_team_id?: string | null
          id?: string
          index_override?: number | null
          is_active?: boolean
          player_id?: string
          position?: number | null
          team_id?: string | null
          tee_id?: string | null
          total_score?: number | null
          tournament_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_players_ghost_for_team_id_fkey"
            columns: ["ghost_for_team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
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
            foreignKeyName: "tournament_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_players_tee_id_fkey"
            columns: ["tee_id"]
            isOneToOne: false
            referencedRelation: "tees"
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
      tournament_playing_group_players: {
        Row: {
          group_id: string
          id: string
          player_id: string
          round_id: string
          team_id: string | null
        }
        Insert: {
          group_id: string
          id?: string
          player_id: string
          round_id: string
          team_id?: string | null
        }
        Update: {
          group_id?: string
          id?: string
          player_id?: string
          round_id?: string
          team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_playing_group_players_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "tournament_playing_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_playing_group_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_playing_group_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_playing_group_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_playing_group_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_playing_group_players_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "tournament_rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_playing_group_players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_playing_groups: {
        Row: {
          created_at: string | null
          id: string
          is_submitted: boolean
          round_id: string
          starting_hole: number
          submitted_at: string | null
          submitted_by: string | null
          tee_time: string | null
          tournament_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_submitted?: boolean
          round_id: string
          starting_hole?: number
          submitted_at?: string | null
          submitted_by?: string | null
          tee_time?: string | null
          tournament_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          is_submitted?: boolean
          round_id?: string
          starting_hole?: number
          submitted_at?: string | null
          submitted_by?: string | null
          tee_time?: string | null
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_playing_groups_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "tournament_rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_playing_groups_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_playing_groups_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_playing_groups_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_playing_groups_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_playing_groups_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_random_draw_games: {
        Row: {
          best_of_count: number | null
          created_at: string
          id: string
          name: string
          round_id: string
          scoring_mode: string
          team_size: number
          tournament_id: string
          updated_at: string
          visible_to_players: boolean
        }
        Insert: {
          best_of_count?: number | null
          created_at?: string
          id?: string
          name: string
          round_id: string
          scoring_mode?: string
          team_size?: number
          tournament_id: string
          updated_at?: string
          visible_to_players?: boolean
        }
        Update: {
          best_of_count?: number | null
          created_at?: string
          id?: string
          name?: string
          round_id?: string
          scoring_mode?: string
          team_size?: number
          tournament_id?: string
          updated_at?: string
          visible_to_players?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "tournament_random_draw_games_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "tournament_rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_random_draw_games_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_random_draw_team_players: {
        Row: {
          bucket_index: number
          player_id: string | null
          team_id: string
        }
        Insert: {
          bucket_index: number
          player_id?: string | null
          team_id: string
        }
        Update: {
          bucket_index?: number
          player_id?: string | null
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_random_draw_team_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_random_draw_team_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_random_draw_team_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_random_draw_team_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_random_draw_team_players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "tournament_random_draw_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_random_draw_teams: {
        Row: {
          created_at: string
          game_id: string
          id: string
          team_index: number
        }
        Insert: {
          created_at?: string
          game_id: string
          id?: string
          team_index: number
        }
        Update: {
          created_at?: string
          game_id?: string
          id?: string
          team_index?: number
        }
        Relationships: [
          {
            foreignKeyName: "tournament_random_draw_teams_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "tournament_random_draw_games"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_round_player_tees: {
        Row: {
          created_at: string
          id: string
          player_id: string
          round_id: string
          tee_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          player_id: string
          round_id: string
          tee_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          player_id?: string
          round_id?: string
          tee_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_round_player_tees_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_round_player_tees_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_round_player_tees_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_round_player_tees_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_round_player_tees_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "tournament_rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_round_player_tees_tee_id_fkey"
            columns: ["tee_id"]
            isOneToOne: false
            referencedRelation: "tees"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_round_results: {
        Row: {
          created_at: string
          differential: number | null
          gross_total: number | null
          holes_completed: number
          id: string
          net_total: number | null
          nine: string
          player_id: string
          round_id: string
          season_id: string | null
          tee_id: string | null
          tee_name: string | null
          tee_rating: number | null
          tee_slope: number | null
          tournament_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          differential?: number | null
          gross_total?: number | null
          holes_completed?: number
          id?: string
          net_total?: number | null
          nine?: string
          player_id: string
          round_id: string
          season_id?: string | null
          tee_id?: string | null
          tee_name?: string | null
          tee_rating?: number | null
          tee_slope?: number | null
          tournament_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          differential?: number | null
          gross_total?: number | null
          holes_completed?: number
          id?: string
          net_total?: number | null
          nine?: string
          player_id?: string
          round_id?: string
          season_id?: string | null
          tee_id?: string | null
          tee_name?: string | null
          tee_rating?: number | null
          tee_slope?: number | null
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_round_results_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_round_results_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_round_results_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_round_results_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_round_results_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "tournament_rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_round_results_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_round_results_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
          {
            foreignKeyName: "tournament_round_results_tee_id_fkey"
            columns: ["tee_id"]
            isOneToOne: false
            referencedRelation: "tees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_round_results_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_round_teams: {
        Row: {
          advanced: boolean | null
          advancement_notes: string | null
          created_at: string
          eliminated_at_hole: number | null
          eliminated_at_round: number | null
          finishing_position: number | null
          id: string
          round_id: string
          team_id: string
          tee_time: string | null
        }
        Insert: {
          advanced?: boolean | null
          advancement_notes?: string | null
          created_at?: string
          eliminated_at_hole?: number | null
          eliminated_at_round?: number | null
          finishing_position?: number | null
          id?: string
          round_id: string
          team_id: string
          tee_time?: string | null
        }
        Update: {
          advanced?: boolean | null
          advancement_notes?: string | null
          created_at?: string
          eliminated_at_hole?: number | null
          eliminated_at_round?: number | null
          finishing_position?: number | null
          id?: string
          round_id?: string
          team_id?: string
          tee_time?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_round_teams_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "tournament_rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_round_teams_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_round_tees: {
        Row: {
          created_at: string
          id: string
          round_id: string
          tee_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          round_id: string
          tee_id: string
        }
        Update: {
          created_at?: string
          id?: string
          round_id?: string
          tee_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_round_tees_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "tournament_rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_round_tees_tee_id_fkey"
            columns: ["tee_id"]
            isOneToOne: false
            referencedRelation: "tees"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_rounds: {
        Row: {
          counts_toward_overall: boolean
          course_id: string | null
          created_at: string | null
          date: string
          exclude_from_index: boolean
          hole_numbers: number[] | null
          id: string
          name: string | null
          num_holes: number
          round_number: number
          score_multiplier: number
          scoring_type: string | null
          session_number: number | null
          status: string
          tournament_id: string
          updated_at: string | null
          winners_count: number | null
        }
        Insert: {
          counts_toward_overall?: boolean
          course_id?: string | null
          created_at?: string | null
          date: string
          exclude_from_index?: boolean
          hole_numbers?: number[] | null
          id?: string
          name?: string | null
          num_holes?: number
          round_number: number
          score_multiplier?: number
          scoring_type?: string | null
          session_number?: number | null
          status?: string
          tournament_id: string
          updated_at?: string | null
          winners_count?: number | null
        }
        Update: {
          counts_toward_overall?: boolean
          course_id?: string | null
          created_at?: string | null
          date?: string
          exclude_from_index?: boolean
          hole_numbers?: number[] | null
          id?: string
          name?: string | null
          num_holes?: number
          round_number?: number
          score_multiplier?: number
          scoring_type?: string | null
          session_number?: number | null
          status?: string
          tournament_id?: string
          updated_at?: string | null
          winners_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_rounds_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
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
          dnf: boolean
          gross_score: number | null
          hole_number: number | null
          hole_scores: Json
          id: string
          is_submitted: boolean
          net_score: number | null
          player_id: string
          playing_group_id: string | null
          round_id: string
          score: number | null
          team_id: string | null
          tournament_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          dnf?: boolean
          gross_score?: number | null
          hole_number?: number | null
          hole_scores?: Json
          id?: string
          is_submitted?: boolean
          net_score?: number | null
          player_id: string
          playing_group_id?: string | null
          round_id: string
          score?: number | null
          team_id?: string | null
          tournament_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          dnf?: boolean
          gross_score?: number | null
          hole_number?: number | null
          hole_scores?: Json
          id?: string
          is_submitted?: boolean
          net_score?: number | null
          player_id?: string
          playing_group_id?: string | null
          round_id?: string
          score?: number | null
          team_id?: string | null
          tournament_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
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
            foreignKeyName: "tournament_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_scores_playing_group_id_fkey"
            columns: ["playing_group_id"]
            isOneToOne: false
            referencedRelation: "tournament_playing_groups"
            referencedColumns: ["id"]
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
      tournament_session_matches: {
        Row: {
          away_team_id: string
          course_id: string | null
          created_at: string
          home_team_id: string
          id: string
          match_format: string
          metadata: Json
          points_per_match: number
          sequence_number: number
          tee_time: string | null
          tournament_day_id: string
          tournament_id: string
          tournament_session_id: string
          updated_at: string
        }
        Insert: {
          away_team_id: string
          course_id?: string | null
          created_at?: string
          home_team_id: string
          id?: string
          match_format: string
          metadata?: Json
          points_per_match?: number
          sequence_number?: number
          tee_time?: string | null
          tournament_day_id: string
          tournament_id: string
          tournament_session_id: string
          updated_at?: string
        }
        Update: {
          away_team_id?: string
          course_id?: string | null
          created_at?: string
          home_team_id?: string
          id?: string
          match_format?: string
          metadata?: Json
          points_per_match?: number
          sequence_number?: number
          tee_time?: string | null
          tournament_day_id?: string
          tournament_id?: string
          tournament_session_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_session_matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_session_matches_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_session_matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_session_matches_tournament_day_id_fkey"
            columns: ["tournament_day_id"]
            isOneToOne: false
            referencedRelation: "tournament_days"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_session_matches_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_session_matches_tournament_session_id_fkey"
            columns: ["tournament_session_id"]
            isOneToOne: false
            referencedRelation: "tournament_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_sessions: {
        Row: {
          course_id: string | null
          created_at: string
          id: string
          is_team_format: boolean
          match_format: string
          max_matches: number | null
          name: string
          points_per_match: number
          session_number: number
          tournament_day_id: string
          updated_at: string
        }
        Insert: {
          course_id?: string | null
          created_at?: string
          id?: string
          is_team_format?: boolean
          match_format: string
          max_matches?: number | null
          name: string
          points_per_match?: number
          session_number: number
          tournament_day_id: string
          updated_at?: string
        }
        Update: {
          course_id?: string | null
          created_at?: string
          id?: string
          is_team_format?: boolean
          match_format?: string
          max_matches?: number | null
          name?: string
          points_per_match?: number
          session_number?: number
          tournament_day_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_sessions_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_sessions_tournament_day_id_fkey"
            columns: ["tournament_day_id"]
            isOneToOne: false
            referencedRelation: "tournament_days"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_signups: {
        Row: {
          amount_paid: number
          created_at: string
          id: string
          notes: string | null
          paid_in_full: boolean
          payment_method: string | null
          player_id: string
          signed_up_at: string
          tournament_id: string
          updated_at: string
          withdrawn_at: string | null
        }
        Insert: {
          amount_paid?: number
          created_at?: string
          id?: string
          notes?: string | null
          paid_in_full?: boolean
          payment_method?: string | null
          player_id: string
          signed_up_at?: string
          tournament_id: string
          updated_at?: string
          withdrawn_at?: string | null
        }
        Update: {
          amount_paid?: number
          created_at?: string
          id?: string
          notes?: string | null
          paid_in_full?: boolean
          payment_method?: string | null
          player_id?: string
          signed_up_at?: string
          tournament_id?: string
          updated_at?: string
          withdrawn_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_signups_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_signups_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_signups_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_signups_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_signups_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_skins_game_players: {
        Row: {
          game_id: string
          player_id: string
        }
        Insert: {
          game_id: string
          player_id: string
        }
        Update: {
          game_id?: string
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_skins_game_players_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "tournament_skins_games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_skins_game_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_skins_game_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_skins_game_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_skins_game_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_skins_games: {
        Row: {
          created_at: string
          id: string
          name: string
          round_id: string
          tournament_id: string
          updated_at: string
          visible_to_players: boolean
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          round_id: string
          tournament_id: string
          updated_at?: string
          visible_to_players?: boolean
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          round_id?: string
          tournament_id?: string
          updated_at?: string
          visible_to_players?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "tournament_skins_games_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "tournament_rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_skins_games_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_team_configs: {
        Row: {
          allow_substitutions: boolean
          created_at: string
          default_points_to_win: number | null
          defending_champion_advantage: number | null
          last_champion: string | null
          notes: string | null
          points_rule: Json
          roster_type: string
          team_size: number
          total_points_available: number | null
          total_teams: number
          tournament_id: string
          updated_at: string
        }
        Insert: {
          allow_substitutions?: boolean
          created_at?: string
          default_points_to_win?: number | null
          defending_champion_advantage?: number | null
          last_champion?: string | null
          notes?: string | null
          points_rule?: Json
          roster_type?: string
          team_size: number
          total_points_available?: number | null
          total_teams?: number
          tournament_id: string
          updated_at?: string
        }
        Update: {
          allow_substitutions?: boolean
          created_at?: string
          default_points_to_win?: number | null
          defending_champion_advantage?: number | null
          last_champion?: string | null
          notes?: string | null
          points_rule?: Json
          roster_type?: string
          team_size?: number
          total_points_available?: number | null
          total_teams?: number
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_team_configs_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: true
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_teams: {
        Row: {
          captain_id: string | null
          color: string | null
          created_at: string | null
          current_points: number | null
          id: string
          is_defending_champion: boolean | null
          name: string
          photo_url: string | null
          points_to_win: number | null
          position: number | null
          total_score: number | null
          tournament_id: string
          updated_at: string | null
        }
        Insert: {
          captain_id?: string | null
          color?: string | null
          created_at?: string | null
          current_points?: number | null
          id?: string
          is_defending_champion?: boolean | null
          name: string
          photo_url?: string | null
          points_to_win?: number | null
          position?: number | null
          total_score?: number | null
          tournament_id: string
          updated_at?: string | null
        }
        Update: {
          captain_id?: string | null
          color?: string | null
          created_at?: string | null
          current_points?: number | null
          id?: string
          is_defending_champion?: boolean | null
          name?: string
          photo_url?: string | null
          points_to_win?: number | null
          position?: number | null
          total_score?: number | null
          tournament_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_teams_captain_id_fkey"
            columns: ["captain_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_teams_captain_id_fkey"
            columns: ["captain_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_teams_captain_id_fkey"
            columns: ["captain_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "tournament_teams_captain_id_fkey"
            columns: ["captain_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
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
          apply_handicap: boolean
          course_id: string | null
          created_at: string | null
          description: string | null
          end_date: string
          entry_fee: number | null
          exclude_from_index: boolean
          format_category: Database["public"]["Enums"]["tournament_format_category"]
          format_subtype: Database["public"]["Enums"]["tournament_format_subtype"]
          id: string
          is_hidden: boolean
          is_registration_open: boolean
          is_test: boolean
          max_participants: number | null
          name: string
          registration_deadline: string | null
          scoring_type: string
          season_id: string | null
          start_date: string
          status: string
          team_size: number | null
          updated_at: string | null
          user_id: string | null
          uses_draft: boolean
        }
        Insert: {
          apply_handicap?: boolean
          course_id?: string | null
          created_at?: string | null
          description?: string | null
          end_date: string
          entry_fee?: number | null
          exclude_from_index?: boolean
          format_category?: Database["public"]["Enums"]["tournament_format_category"]
          format_subtype?: Database["public"]["Enums"]["tournament_format_subtype"]
          id?: string
          is_hidden?: boolean
          is_registration_open?: boolean
          is_test?: boolean
          max_participants?: number | null
          name: string
          registration_deadline?: string | null
          scoring_type: string
          season_id?: string | null
          start_date: string
          status?: string
          team_size?: number | null
          updated_at?: string | null
          user_id?: string | null
          uses_draft?: boolean
        }
        Update: {
          apply_handicap?: boolean
          course_id?: string | null
          created_at?: string | null
          description?: string | null
          end_date?: string
          entry_fee?: number | null
          exclude_from_index?: boolean
          format_category?: Database["public"]["Enums"]["tournament_format_category"]
          format_subtype?: Database["public"]["Enums"]["tournament_format_subtype"]
          id?: string
          is_hidden?: boolean
          is_registration_open?: boolean
          is_test?: boolean
          max_participants?: number | null
          name?: string
          registration_deadline?: string | null
          scoring_type?: string
          season_id?: string | null
          start_date?: string
          status?: string
          team_size?: number | null
          updated_at?: string | null
          user_id?: string | null
          uses_draft?: boolean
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
      website_feedback: {
        Row: {
          category: string | null
          created_at: string
          email: string | null
          id: string
          ip_hash: string | null
          is_resolved: boolean
          message: string
          metadata: Json | null
          player_id: string | null
          player_name: string | null
          resolved_at: string | null
          source: string
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          category?: string | null
          created_at?: string
          email?: string | null
          id?: string
          ip_hash?: string | null
          is_resolved?: boolean
          message: string
          metadata?: Json | null
          player_id?: string | null
          player_name?: string | null
          resolved_at?: string | null
          source?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          email?: string | null
          id?: string
          ip_hash?: string | null
          is_resolved?: boolean
          message?: string
          metadata?: Json | null
          player_id?: string | null
          player_name?: string | null
          resolved_at?: string | null
          source?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "website_feedback_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "website_feedback_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "website_feedback_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "website_feedback_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      active_matches_only: {
        Row: {
          away_team_id: string | null
          away_team_score: number | null
          course: string | null
          course_id: string | null
          created_at: string | null
          date: string | null
          home_team_id: string | null
          home_team_score: number | null
          id: string | null
          is_playoff: boolean | null
          notes: string | null
          season_id: string | null
          skip_reason: string | null
          status: string | null
          updated_at: string | null
          week_number: number | null
        }
        Insert: {
          away_team_id?: string | null
          away_team_score?: number | null
          course?: string | null
          course_id?: string | null
          created_at?: string | null
          date?: string | null
          home_team_id?: string | null
          home_team_score?: number | null
          id?: string | null
          is_playoff?: boolean | null
          notes?: string | null
          season_id?: string | null
          skip_reason?: string | null
          status?: string | null
          updated_at?: string | null
          week_number?: number | null
        }
        Update: {
          away_team_id?: string | null
          away_team_score?: number | null
          course?: string | null
          course_id?: string | null
          created_at?: string | null
          date?: string | null
          home_team_id?: string | null
          home_team_score?: number | null
          id?: string | null
          is_playoff?: boolean | null
          notes?: string | null
          season_id?: string | null
          skip_reason?: string | null
          status?: string | null
          updated_at?: string | null
          week_number?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_player_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_week_totals"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_actual_team_id"]
          },
          {
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_team_id"]
          },
          {
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["player_team_id"]
          },
          {
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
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
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "teams_with_players_view"
            referencedColumns: ["team_id"]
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
            referencedRelation: "nine_and_nine_player_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_season_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "nine_and_nine_team_week_totals"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_actual_team_id"]
          },
          {
            foreignKeyName: "matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["opponent_team_id"]
          },
          {
            foreignKeyName: "matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
            referencedColumns: ["player_team_id"]
          },
          {
            foreignKeyName: "matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "player_matches_extended"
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
            foreignKeyName: "matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "teams_with_players_view"
            referencedColumns: ["team_id"]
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
      index_change_leaderboard: {
        Row: {
          current_index: number | null
          current_week: number | null
          index_performance_ratio: number | null
          percent_change: number | null
          player_id: string | null
          player_name: string | null
          season_id: string | null
          season_name: string | null
          starting_index: number | null
          starting_week: number | null
          trend: string | null
        }
        Relationships: [
          {
            foreignKeyName: "player_index_history_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_index_history_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_index_history_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_index_history_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_index_history_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_index_history_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
        ]
      }
      linked_players: {
        Row: {
          auth_email: string | null
          auth_user_id: string | null
          handicap_index: number | null
          is_active: boolean | null
          is_verified: boolean | null
          linked_at: string | null
          linked_by: string | null
          notes: string | null
          player_email: string | null
          player_id: string | null
          player_name: string | null
        }
        Relationships: []
      }
      nine_and_nine_player_season_standings: {
        Row: {
          avg_weekly_score: number | null
          best_weekly_score: number | null
          division_points: number | null
          division_wins: number | null
          forfeits: number | null
          match_points: number | null
          player_id: string | null
          player_name: string | null
          position: number | null
          rounds_played: number | null
          season_id: string | null
          team_id: string | null
          team_name: string | null
          total_score: number | null
          weeks: number | null
        }
        Relationships: [
          {
            foreignKeyName: "player_round_entries_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_round_entries_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_round_entries_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "player_round_entries_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_round_entries_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_round_entries_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["season_id"]
          },
        ]
      }
      nine_and_nine_team_season_standings: {
        Row: {
          avg_weekly_total: number | null
          best_weekly_total: number | null
          season_id: string | null
          team_id: string | null
          team_name: string | null
          total_score: number | null
          week_wins: number | null
          weeks: number | null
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
      nine_and_nine_team_week_totals: {
        Row: {
          entries: number | null
          season_id: string | null
          team_id: string | null
          team_total: number | null
          week_number: number | null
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
      nine_side_tee_time_view: {
        Row: {
          away_team_name: string | null
          course_name: string | null
          home_team_name: string | null
          match_date: string | null
          match_id: string | null
          nine_played: string | null
          players: Json | null
          players_at_slot: number | null
          tee_time: string | null
          tee_time_slot: string | null
          week_number: number | null
        }
        Relationships: [
          {
            foreignKeyName: "player_matches_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "active_matches_only"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_matches_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      player_matches_extended: {
        Row: {
          course_id: string | null
          course_name: string | null
          created_at: string | null
          date: string | null
          gross_score: number | null
          id: string | null
          match_id: string | null
          match_status: string | null
          net_score: number | null
          nine_played: string | null
          opponent_absent: boolean | null
          opponent_actual_team_id: string | null
          opponent_actual_team_name: string | null
          opponent_confirmed: boolean | null
          opponent_confirmed_at: string | null
          opponent_confirmed_by: string | null
          opponent_gross_score: number | null
          opponent_handicap: number | null
          opponent_handicap_index: number | null
          opponent_id: string | null
          opponent_name: string | null
          opponent_net_score: number | null
          opponent_points: number | null
          opponent_team_id: string | null
          opponent_team_name: string | null
          opponent_tee_id: string | null
          opponent_tee_name: string | null
          player_absent: boolean | null
          player_confirmed: boolean | null
          player_confirmed_at: string | null
          player_confirmed_by: string | null
          player_handicap: number | null
          player_handicap_index: number | null
          player_id: string | null
          player_name: string | null
          player_team_id: string | null
          player_team_name: string | null
          player_tee_id: string | null
          player_tee_name: string | null
          points: number | null
          position: number | null
          season_id: string | null
          status: string | null
          team_id: string | null
          team_name: string | null
          tee_id: string | null
          tee_name: string | null
          tee_time: string | null
          updated_at: string | null
          week_number: number | null
        }
        Relationships: [
          {
            foreignKeyName: "matches_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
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
          {
            foreignKeyName: "player_matches_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "active_matches_only"
            referencedColumns: ["id"]
          },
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
            referencedRelation: "linked_players"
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
            foreignKeyName: "player_matches_opponent_id_fkey"
            columns: ["opponent_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_matches_opponent_tee_id_fkey"
            columns: ["opponent_tee_id"]
            isOneToOne: false
            referencedRelation: "tees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_matches_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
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
            foreignKeyName: "player_matches_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_matches_player_tee_id_fkey"
            columns: ["player_tee_id"]
            isOneToOne: false
            referencedRelation: "tees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_matches_player_tee_id_fkey"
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
            referencedRelation: "linked_players"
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
          {
            foreignKeyName: "player_statistics_base_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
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
      team_leaderboard: {
        Row: {
          matches_played: number | null
          matches_won: number | null
          rank: number | null
          season_id: string | null
          team_id: string | null
          team_name: string | null
          total_points: number | null
        }
        Relationships: []
      }
      team_leaderboard_view: {
        Row: {
          first_half_matches: number | null
          first_half_points: number | null
          first_half_rank: number | null
          first_half_wins: number | null
          has_split: boolean | null
          matches_played: number | null
          matches_won: number | null
          rank: number | null
          season_id: string | null
          second_half_matches: number | null
          second_half_points: number | null
          second_half_rank: number | null
          second_half_wins: number | null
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
      teams_with_players_view: {
        Row: {
          player_id: string | null
          player_index: number | null
          player_name: string | null
          position: number | null
          team_id: string | null
          team_name: string | null
          team_player_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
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
            foreignKeyName: "team_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_index_rounds: {
        Row: {
          counts_after: string | null
          course_nickname: string | null
          differential_18h: number | null
          differential_9h: number | null
          gross_score: number | null
          id: string | null
          player_id: string | null
          rating: number | null
          round_date: string | null
          score_multiplier: number | null
          slope: number | null
          source: string | null
          tournament_name: string | null
        }
        Relationships: []
      }
      unlinked_players: {
        Row: {
          created_at: string | null
          email: string | null
          handicap_index: number | null
          id: string | null
          is_active: boolean | null
          name: string | null
          phone: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      _best_ball_pair_players: {
        Args: { p_set: number; p_team_id: string }
        Returns: {
          player_a: string
          player_b: string
          slot: number
        }[]
      }
      _best_ball_pairs: {
        Args: { p_set: number; p_team_id: string }
        Returns: Json
      }
      _hr_require_admin: { Args: never; Returns: undefined }
      _playoff_matchup: {
        Args: {
          p_away: string
          p_home: string
          p_season_id: string
          p_week: number
        }
        Returns: Json
      }
      _playoff_seed: {
        Args: { p_half: string; p_rank: number; p_season: string }
        Returns: string
      }
      _playoff_team_match_score: {
        Args: { p_match_id: string; p_team_id: string }
        Returns: number
      }
      _random_draw_require_admin: { Args: never; Returns: undefined }
      _regen_tournament_draft_picks: {
        Args: { p_draft_id: string }
        Returns: undefined
      }
      _resolve_player_tee: {
        Args: {
          p_course_id: string
          p_player_id: string
          p_position: number
          p_season_id: string
        }
        Returns: string
      }
      _skins_require_admin: { Args: never; Returns: undefined }
      activate_season_by_type: {
        Args: { p_season_id: string; p_season_type: string }
        Returns: undefined
      }
      add_player_to_tournament: {
        Args: {
          p_index_override?: number
          p_is_active?: boolean
          p_player_id: string
          p_position?: number
          p_team_id?: string
          p_tournament_id: string
        }
        Returns: {
          best_ball_team_id: number | null
          created_at: string | null
          ghost_for_team_id: string | null
          id: string
          index_override: number | null
          is_active: boolean
          player_id: string
          position: number | null
          team_id: string | null
          tee_id: string | null
          total_score: number | null
          tournament_id: string
          updated_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "tournament_players"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_add_tournament_signup: {
        Args: {
          p_amount_paid?: number
          p_notes?: string
          p_paid_in_full?: boolean
          p_payment_method?: string
          p_player_id: string
          p_tournament_id: string
        }
        Returns: Json
      }
      admin_append_week: {
        Args: {
          p_season_id: string
          p_week_date?: string
          p_week_number: number
        }
        Returns: Json
      }
      admin_auto_build_teams: {
        Args: { p_method?: string; p_tournament_id: string }
        Returns: {
          players_paired: number
          teams_created: number
        }[]
      }
      admin_backfill_player_index_history: {
        Args: { p_season_id: string }
        Returns: Json
      }
      admin_backfill_player_statistics: {
        Args: never
        Returns: {
          message: string
          processed_players: number
          success: boolean
          total_matches: number
        }[]
      }
      admin_bulk_set_round_player_tees: {
        Args: { p_assignments: Json; p_round_id: string }
        Returns: undefined
      }
      admin_clear_historical_tournament_scores: { Args: never; Returns: Json }
      admin_create_best_ball_matchup: {
        Args: {
          p_away_team: string
          p_home_team: string
          p_season_id: string
          p_week: number
        }
        Returns: Json
      }
      admin_create_random_draw_game: {
        Args: {
          p_best_of_count?: number
          p_name: string
          p_round_id: string
          p_scoring_mode?: string
          p_team_size?: number
          p_tournament_id: string
        }
        Returns: string
      }
      admin_create_skins_game: {
        Args: { p_name: string; p_round_id: string; p_tournament_id: string }
        Returns: string
      }
      admin_delete_and_renumber_week: {
        Args: { p_season_id: string; p_week_number: number }
        Returns: Json
      }
      admin_delete_best_ball_matchup: { Args: { p_id: string }; Returns: Json }
      admin_delete_board_member: { Args: { p_id: string }; Returns: Json }
      admin_delete_matches_by_ids: {
        Args: { p_match_ids: string[] }
        Returns: Json
      }
      admin_delete_matches_for_season: {
        Args: { p_season_id: string }
        Returns: Json
      }
      admin_delete_matches_for_week: {
        Args: { p_season_id: string; p_week_number: number }
        Returns: Json
      }
      admin_delete_random_draw_game: {
        Args: { p_game_id: string }
        Returns: undefined
      }
      admin_delete_season_tee_age_override: {
        Args: { p_course_id: string; p_min_age: number; p_season_id: string }
        Returns: boolean
      }
      admin_delete_season_tee_mapping: {
        Args: {
          p_course_id: string
          p_position_group: number
          p_season_id: string
        }
        Returns: boolean
      }
      admin_delete_skins_game: {
        Args: { p_game_id: string }
        Returns: undefined
      }
      admin_delete_tournament_round: {
        Args: { p_round_id: string; p_tournament_id: string }
        Returns: Json
      }
      admin_edit_match_scores: {
        Args: {
          p_admin_user_id: string
          p_edit_reason?: string
          p_match_id: string
          p_scores: Json
        }
        Returns: Json
      }
      admin_force_complete_player_match: {
        Args: {
          p_gross_score?: number
          p_net_score?: number
          p_opponent_absent?: boolean
          p_opponent_gross_score?: number
          p_opponent_net_score?: number
          p_opponent_points?: number
          p_player_absent?: boolean
          p_player_match_id: string
          p_points?: number
        }
        Returns: Json
      }
      admin_generate_best_ball_matches: {
        Args: {
          p_course_id: string
          p_match_date: string
          p_season_id: string
          p_week: number
        }
        Returns: Json
      }
      admin_generate_best_ball_pairings: {
        Args: {
          p_overwrite?: boolean
          p_round_id?: string
          p_tournament_id: string
        }
        Returns: Json
      }
      admin_generate_playing_groups_by_bucket:
        | {
            Args: {
              p_interval_minutes?: number
              p_overwrite?: boolean
              p_round_id: string
              p_start_time?: string
              p_tournament_id: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_interval_minutes?: number
              p_offset?: number
              p_overwrite?: boolean
              p_round_id: string
              p_start_time?: string
              p_tournament_id: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_interval_minutes?: number
              p_offset?: number
              p_overwrite?: boolean
              p_round_id: string
              p_scramble?: boolean
              p_seed?: number
              p_start_time?: string
              p_tournament_id: string
            }
            Returns: Json
          }
      admin_generate_playing_groups_from_teams:
        | {
            Args: {
              p_overwrite?: boolean
              p_round_id: string
              p_tournament_id: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_interval_minutes?: number
              p_overwrite?: boolean
              p_round_id: string
              p_start_time?: string
              p_tournament_id: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_interval_minutes?: number
              p_overwrite?: boolean
              p_round_id: string
              p_start_time?: string
              p_teams_per_group?: number
              p_tournament_id: string
            }
            Returns: Json
          }
      admin_generate_playing_groups_individual: {
        Args: {
          p_group_size?: number
          p_interval_minutes?: number
          p_overwrite?: boolean
          p_round_id: string
          p_start_time?: string
          p_tournament_id: string
        }
        Returns: Json
      }
      admin_generate_playing_groups_mixed_teams: {
        Args: {
          p_group_size?: number
          p_interval_minutes?: number
          p_overwrite?: boolean
          p_round_id: string
          p_start_time?: string
          p_tournament_id: string
        }
        Returns: Json
      }
      admin_generate_playoff_matches: {
        Args: {
          p_course_id: string
          p_match_date: string
          p_round: number
          p_season_id: string
        }
        Returns: Json
      }
      admin_generate_random_draw_teams: {
        Args: { p_game_id: string }
        Returns: undefined
      }
      admin_get_tournament_signups_for_teams: {
        Args: { p_tournament_id: string }
        Returns: {
          amount_paid: number
          notes: string
          paid_in_full: boolean
          payment_method: string
          player_handicap: number
          player_id: string
          player_name: string
          signed_up_at: string
          signup_id: string
        }[]
      }
      admin_get_tournament_tees: {
        Args: { p_tournament_id: string }
        Returns: Json
      }
      admin_group_best_ball_tee_times: {
        Args: {
          p_first_tee_time?: string
          p_gap_minutes?: number
          p_pair_nines?: Json
          p_season_id: string
          p_week: number
        }
        Returns: Json
      }
      admin_import_signups_to_tournament: {
        Args: { p_signup_ids: string[]; p_tournament_id: string }
        Returns: {
          imported_count: number
          tournament_player_ids: string[]
        }[]
      }
      admin_insert_and_renumber_week: {
        Args: {
          p_course_id?: string
          p_season_id: string
          p_week_date?: string
          p_week_number: number
        }
        Returns: Json
      }
      admin_move_player_match_pair: {
        Args: { p_new_tee_time: string; p_player_match_id: string }
        Returns: Json
      }
      admin_move_team_between_groups: {
        Args: {
          p_from_group_id: string
          p_round_id?: string
          p_team_id: string
          p_to_group_id?: string
        }
        Returns: Json
      }
      admin_recalc_tournament_results: {
        Args: { p_tournament_id: string }
        Returns: Json
      }
      admin_remove_tournament_signup: {
        Args: { p_signup_id: string }
        Returns: boolean
      }
      admin_rename_skins_game: {
        Args: { p_game_id: string; p_name: string }
        Returns: undefined
      }
      admin_seed_scramble_from_league: {
        Args: { p_tournament_id: string; p_year_end_tournament_id?: string }
        Returns: Json
      }
      admin_set_player_manual_starting_index: {
        Args: { p_player_id: string; p_value: number }
        Returns: Json
      }
      admin_set_playoff_seed: {
        Args: {
          p_half: string
          p_rank: number
          p_season_id: string
          p_team_id: string
        }
        Returns: Json
      }
      admin_set_random_draw_game_visibility: {
        Args: { p_game_id: string; p_visible: boolean }
        Returns: undefined
      }
      admin_set_random_draw_slot_player: {
        Args: {
          p_bucket_index: number
          p_player_id?: string
          p_team_id: string
        }
        Returns: undefined
      }
      admin_set_round_counts_toward_overall: {
        Args: { p_counts: boolean; p_round_id: string }
        Returns: undefined
      }
      admin_set_round_player_tee: {
        Args: { p_player_id: string; p_round_id: string; p_tee_id: string }
        Returns: undefined
      }
      admin_set_round_tees: {
        Args: { p_round_id: string; p_tee_ids: string[] }
        Returns: undefined
      }
      admin_set_skins_game_players: {
        Args: { p_game_id: string; p_player_ids: string[] }
        Returns: number
      }
      admin_set_skins_game_visibility: {
        Args: { p_game_id: string; p_visible: boolean }
        Returns: undefined
      }
      admin_set_tournament_round_exclude_from_index: {
        Args: { p_exclude: boolean; p_round_id: string }
        Returns: Json
      }
      admin_set_tournament_round_score_multiplier: {
        Args: { p_multiplier: number; p_round_id: string }
        Returns: Json
      }
      admin_set_tournament_uses_draft: {
        Args: { p_tournament_id: string; p_uses_draft: boolean }
        Returns: Json
      }
      admin_set_week_skip_reason: {
        Args: {
          p_season_id: string
          p_skip_reason: string
          p_week_number: number
        }
        Returns: Json
      }
      admin_swap_board_member_order: {
        Args: { p_member_a_id: string; p_member_b_id: string }
        Returns: Json
      }
      admin_swap_player_match_groups: {
        Args: {
          p_season_id?: string
          p_source_nine: string
          p_source_tee_time: string
          p_target_nine: string
          p_target_tee_time: string
          p_week_number?: number
        }
        Returns: Json
      }
      admin_update_group_tee_time: {
        Args: {
          p_group_id: string
          p_starting_hole?: number
          p_tee_time?: string
        }
        Returns: Json
      }
      admin_update_player:
        | {
            Args: {
              p_date_of_birth?: string
              p_email?: string
              p_index?: number
              p_name?: string
              p_phone?: string
              p_player_id: string
            }
            Returns: {
              created_at: string
              date_of_birth: string
              email: string
              id: string
              index: number
              is_active: boolean
              name: string
              phone: string
              updated_at: string
              years_active: number
            }[]
          }
        | {
            Args: {
              p_date_of_birth?: string
              p_email?: string
              p_first_name?: string
              p_index?: number
              p_last_name?: string
              p_name?: string
              p_phone?: string
              p_player_id: string
              p_skipped_years?: number[]
              p_year_joined?: number
            }
            Returns: {
              created_at: string | null
              date_of_birth: string | null
              discord_handle: string | null
              email: string
              first_name: string | null
              handicap_index: number | null
              id: string
              index: number
              is_active: boolean
              last_name: string | null
              manual_starting_index: number | null
              name: string
              phone: string | null
              profile_photo_url: string | null
              skipped_years: number[]
              tee_time_preference: string | null
              tee_time_preference_note: string | null
              updated_at: string | null
              year_joined: number | null
              years_active: number | null
            }[]
            SetofOptions: {
              from: "*"
              to: "players"
              isOneToOne: false
              isSetofReturn: true
            }
          }
      admin_update_player_dues: {
        Args: {
          p_amount_paid?: number
          p_paid_in_full?: boolean
          p_player_id: string
          p_season_id: string
        }
        Returns: Json
      }
      admin_update_player_match_nine: {
        Args: { p_nine_played: string; p_player_match_id: string }
        Returns: Json
      }
      admin_update_random_draw_game: {
        Args: {
          p_best_of_count?: number
          p_game_id: string
          p_name?: string
          p_scoring_mode?: string
          p_team_size?: number
        }
        Returns: undefined
      }
      admin_update_tournament: {
        Args: {
          p_course_id?: string
          p_description?: string
          p_end_date: string
          p_entry_fee?: number
          p_exclude_from_index?: boolean
          p_format_category: string
          p_format_subtype: string
          p_is_hidden?: boolean
          p_is_registration_open?: boolean
          p_max_participants?: number
          p_name: string
          p_registration_deadline?: string
          p_scoring_type: string
          p_season_id: string
          p_start_date: string
          p_status: string
          p_team_size?: number
          p_tournament_id: string
        }
        Returns: {
          apply_handicap: boolean
          course_id: string | null
          created_at: string | null
          description: string | null
          end_date: string
          entry_fee: number | null
          exclude_from_index: boolean
          format_category: Database["public"]["Enums"]["tournament_format_category"]
          format_subtype: Database["public"]["Enums"]["tournament_format_subtype"]
          id: string
          is_hidden: boolean
          is_registration_open: boolean
          is_test: boolean
          max_participants: number | null
          name: string
          registration_deadline: string | null
          scoring_type: string
          season_id: string | null
          start_date: string
          status: string
          team_size: number | null
          updated_at: string | null
          user_id: string | null
          uses_draft: boolean
        }
        SetofOptions: {
          from: "*"
          to: "tournaments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_update_tournament_signup_payment: {
        Args: {
          p_amount_paid: number
          p_paid_in_full: boolean
          p_payment_method?: string
          p_signup_id: string
        }
        Returns: boolean
      }
      admin_update_week_course: {
        Args: {
          p_course_id: string
          p_season_id: string
          p_week_number: number
        }
        Returns: Json
      }
      admin_update_week_date: {
        Args: { p_new_date: string; p_season_id: string; p_week_number: number }
        Returns: Json
      }
      admin_upsert_app_release: {
        Args: {
          p_latest_version: string
          p_min_version?: string
          p_platform: string
          p_release_notes?: string
        }
        Returns: {
          latest_version: string
          min_version: string | null
          platform: string
          release_notes: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "app_releases"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_upsert_board_member: {
        Args: {
          p_display_order?: number
          p_end_date?: string
          p_id?: string
          p_is_active?: boolean
          p_is_voting?: boolean
          p_player_id?: string
          p_position_title: string
          p_start_date?: string
        }
        Returns: Json
      }
      admin_upsert_season_tee_age_override: {
        Args: {
          p_course_id: string
          p_min_age: number
          p_priority?: number
          p_season_id: string
          p_tee_id: string
        }
        Returns: string
      }
      admin_upsert_season_tee_mapping: {
        Args: {
          p_course_id: string
          p_position_group: number
          p_season_id: string
          p_tee_id: string
        }
        Returns: string
      }
      admin_upsert_tournament_round: {
        Args: {
          p_course_id?: string
          p_date: string
          p_name?: string
          p_num_holes?: number
          p_round_id?: string
          p_round_number: number
          p_scoring_type?: string
          p_status?: string
          p_team_ids?: string[]
          p_team_tee_times?: Json
          p_tournament_id: string
        }
        Returns: Json
      }
      admin_upsert_tournament_score: {
        Args: {
          p_dnf: boolean
          p_gross_score: number
          p_hole_scores: Json
          p_id: string
          p_net_score: number
          p_player_id: string
          p_round_id: string
          p_team_id: string
          p_tournament_id: string
        }
        Returns: string
      }
      apply_player_field_overrides: {
        Args: { p_overrides: Json; p_target_id: string }
        Returns: undefined
      }
      apply_player_tee_preference_to_matches: {
        Args: { p_player_id: string; p_season_id: string }
        Returns: Json
      }
      assign_player_to_group: {
        Args: { p_group_id: string; p_player_id: string }
        Returns: Json
      }
      assign_tournament_players_to_team: {
        Args: {
          p_team_id: string
          p_tournament_id: string
          p_tournament_player_ids: string[]
        }
        Returns: {
          updated_count: number
        }[]
      }
      audit_playing_group_patterns: {
        Args: {
          p_round_a_id: string
          p_round_b_id: string
          p_tournament_id: string
        }
        Returns: Json
      }
      backfill_team_cup_player_points: {
        Args: { p_tournament_id: string }
        Returns: Json
      }
      batch_update_player_match_handicaps: {
        Args: { p_updates: Json }
        Returns: {
          error_message: string
          player_match_id: string
          success: boolean
        }[]
      }
      bulk_link_players_by_email: { Args: never; Returns: Json }
      calc_point_value: {
        Args: {
          p_hole_number: number
          p_opponent_gross_score: number
          p_opponent_handicap: number
          p_player_gross_score: number
          p_player_handicap: number
          p_player_id: string
        }
        Returns: number
      }
      calculate_adjusted_gross_score: {
        Args: { p_player_match_id: string }
        Returns: number
      }
      calculate_adjusted_score_for_holes: {
        Args: {
          p_course_handicap: number
          p_course_id: string
          p_hole_scores: number[]
          p_tee_id: string
        }
        Returns: number
      }
      calculate_nine_hole_course_handicap: {
        Args: {
          p_nine_hole_rating: number
          p_nine_hole_slope: number
          p_par?: number
          p_player_index: number
        }
        Returns: number
      }
      calculate_round_differential: {
        Args: { p_score: number; p_slope_rating: number; p_tee_rating: number }
        Returns: number
      }
      calculate_round_differential_from_tee:
        | { Args: { p_score: number; p_tee_id: string }; Returns: number }
        | {
            Args: {
              p_holes_played?: number
              p_nine_played?: string
              p_score: number
              p_tee_id: string
            }
            Returns: number
          }
      calculate_stroke_allocation: {
        Args: {
          p_hole_stroke_index: number
          p_opponent_handicap: number
          p_player_handicap: number
        }
        Returns: boolean
      }
      cancel_draft: { Args: { p_draft_id: string }; Returns: Json }
      cancel_match_absence: {
        Args: { p_player_match_id: string }
        Returns: Json
      }
      check_auth_email_exists: { Args: { p_email: string }; Returns: boolean }
      check_email_auth_status: { Args: { p_email: string }; Returns: Json }
      check_player_email_exists: { Args: { p_email: string }; Returns: string }
      close_draft: { Args: { p_draft_id: string }; Returns: Json }
      complete_match: {
        Args: {
          p_opponent_gross_total: number
          p_opponent_match_id: string
          p_opponent_net_total: number
          p_opponent_points: number
          p_player_gross_total: number
          p_player_match_id: string
          p_player_net_total: number
          p_player_points: number
        }
        Returns: Json
      }
      complete_player_match: {
        Args: {
          p_opponent_gross: number
          p_opponent_net: number
          p_opponent_points: number
          p_player_gross: number
          p_player_match_id: string
          p_player_net: number
          p_player_points: number
        }
        Returns: Json
      }
      compute_player_combined_index_as_of: {
        Args: { p_as_of_date: string; p_player_id: string; p_season_id: string }
        Returns: number
      }
      compute_player_index_from_gross: {
        Args: { p_player_id: string }
        Returns: number
      }
      compute_player_index_from_gross_as_of: {
        Args: { p_as_of_date: string; p_player_id: string }
        Returns: number
      }
      compute_player_tournament_index: {
        Args: { p_player_id: string; p_season_id: string }
        Returns: number
      }
      compute_player_tournament_index_as_of: {
        Args: { p_as_of_date: string; p_player_id: string; p_season_id: string }
        Returns: number
      }
      confirm_match_scorecard: {
        Args: {
          p_confirmed_by: string
          p_session_match_id: string
          p_team_side: string
        }
        Returns: Json
      }
      confirm_scorecard: {
        Args: {
          p_gross_score?: number
          p_net_score?: number
          p_opponent_absent?: boolean
          p_opponent_gross_score?: number
          p_opponent_net_score?: number
          p_opponent_points?: number
          p_player_absent?: boolean
          p_player_match_id: string
          p_points?: number
          p_side: string
        }
        Returns: Json
      }
      create_banner_message: {
        Args: {
          p_auto_hide_duration?: number
          p_end_date?: string
          p_is_active?: boolean
          p_message: string
          p_severity?: string
          p_start_date?: string
          p_storage_key?: string
        }
        Returns: {
          auto_hide_duration: number | null
          created_at: string
          created_by: string | null
          end_date: string | null
          id: string
          is_active: boolean
          message: string
          severity: string
          start_date: string | null
          storage_key: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "banner_messages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      create_individual_match: {
        Args: {
          p_course_id: string
          p_date: string
          p_player1_id: string
          p_player2_id: string
          p_season_id: string
          p_tee_time?: string
          p_week_number: number
        }
        Returns: {
          away_team_id: string | null
          away_team_score: number | null
          course: string | null
          course_id: string | null
          created_at: string | null
          date: string
          home_team_id: string | null
          home_team_score: number | null
          id: string
          is_best_ball: boolean
          is_playoff: boolean
          notes: string | null
          season_id: string
          skip_reason: string | null
          status: string
          updated_at: string | null
          week_number: number
        }
        SetofOptions: {
          from: "*"
          to: "matches"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_individual_season_teams: {
        Args: { p_player_ids: string[]; p_season_id: string }
        Returns: number
      }
      create_manual_round:
        | {
            Args: {
              p_course_id: string
              p_created_by?: string
              p_notes?: string
              p_player_id: string
              p_round_date: string
              p_round_type?: string
              p_score: number
              p_slope_rating?: number
              p_tee_rating?: number
            }
            Returns: string
          }
        | {
            Args: {
              p_course_id: string
              p_created_by?: string
              p_holes_played?: number
              p_nine_played?: string
              p_notes?: string
              p_player_id: string
              p_round_date: string
              p_round_type?: string
              p_score: number
              p_tee_id: string
            }
            Returns: string
          }
      create_player_for_signup: {
        Args: {
          p_date_of_birth?: string
          p_email: string
          p_index?: number
          p_name: string
          p_phone?: string
          p_year_joined?: number
          p_years_active?: number
        }
        Returns: Json
      }
      create_playing_group: {
        Args: {
          p_round_id: string
          p_starting_hole?: number
          p_tee_time?: string
          p_tournament_id: string
        }
        Returns: Json
      }
      create_season:
        | {
            Args: {
              p_end_date?: string
              p_is_active?: boolean
              p_name: string
              p_season_type?: string
              p_split_week_number?: number
              p_start_date: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_end_date: string
              p_is_active?: boolean
              p_name: string
              p_season_type?: string
              p_start_date: string
            }
            Returns: {
              created_at: string | null
              created_by: string | null
              creator: string | null
              end_date: string
              finalized_at: string | null
              handicap_count_solo_rounds: boolean
              handicap_match_weight: number
              handicap_tournament_best_n: number | null
              handicap_tournament_last_m: number | null
              handicap_tournament_weight: number
              id: string
              index_performance_constant: number
              is_active: boolean | null
              kp_game_fee: number
              name: string
              playoff_start_week: number | null
              pot_game_fee: number
              pot_game_gross_exclude: number
              scoring_version: string
              season_type: string
              split_week_number: number | null
              start_date: string
              updated_at: string | null
            }
            SetofOptions: {
              from: "*"
              to: "seasons"
              isOneToOne: true
              isSetofReturn: false
            }
          }
      create_team_match: {
        Args: {
          p_away_team_id: string
          p_course: string
          p_course_id: string
          p_date: string
          p_home_team_id: string
          p_season_id: string
          p_status: string
          p_week_number: number
        }
        Returns: {
          match_id: string
        }[]
      }
      create_tournament:
        | {
            Args: {
              p_course_id?: string
              p_description?: string
              p_end_date: string
              p_entry_fee?: number
              p_is_registration_open?: boolean
              p_max_participants?: number
              p_name: string
              p_registration_deadline?: string
              p_scoring_type: string
              p_season_id: string
              p_start_date: string
              p_status?: string
              p_team_size?: number
            }
            Returns: {
              apply_handicap: boolean
              course_id: string | null
              created_at: string | null
              description: string | null
              end_date: string
              entry_fee: number | null
              exclude_from_index: boolean
              format_category: Database["public"]["Enums"]["tournament_format_category"]
              format_subtype: Database["public"]["Enums"]["tournament_format_subtype"]
              id: string
              is_hidden: boolean
              is_registration_open: boolean
              is_test: boolean
              max_participants: number | null
              name: string
              registration_deadline: string | null
              scoring_type: string
              season_id: string | null
              start_date: string
              status: string
              team_size: number | null
              updated_at: string | null
              user_id: string | null
              uses_draft: boolean
            }
            SetofOptions: {
              from: "*"
              to: "tournaments"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: {
              p_course_id?: string
              p_description?: string
              p_end_date: string
              p_entry_fee?: number
              p_format_category?: Database["public"]["Enums"]["tournament_format_category"]
              p_format_subtype?: Database["public"]["Enums"]["tournament_format_subtype"]
              p_is_registration_open?: boolean
              p_max_participants?: number
              p_name: string
              p_registration_deadline?: string
              p_scoring_type: string
              p_season_id: string
              p_start_date: string
              p_status?: string
              p_team_size?: number
            }
            Returns: {
              apply_handicap: boolean
              course_id: string | null
              created_at: string | null
              description: string | null
              end_date: string
              entry_fee: number | null
              exclude_from_index: boolean
              format_category: Database["public"]["Enums"]["tournament_format_category"]
              format_subtype: Database["public"]["Enums"]["tournament_format_subtype"]
              id: string
              is_hidden: boolean
              is_registration_open: boolean
              is_test: boolean
              max_participants: number | null
              name: string
              registration_deadline: string | null
              scoring_type: string
              season_id: string | null
              start_date: string
              status: string
              team_size: number | null
              updated_at: string | null
              user_id: string | null
              uses_draft: boolean
            }
            SetofOptions: {
              from: "*"
              to: "tournaments"
              isOneToOne: true
              isSetofReturn: false
            }
          }
      create_tournament_team:
        | {
            Args: {
              p_name: string
              p_position?: number
              p_tournament_id: string
            }
            Returns: {
              captain_id: string | null
              color: string | null
              created_at: string | null
              current_points: number | null
              id: string
              is_defending_champion: boolean | null
              name: string
              photo_url: string | null
              points_to_win: number | null
              position: number | null
              total_score: number | null
              tournament_id: string
              updated_at: string | null
            }
            SetofOptions: {
              from: "*"
              to: "tournament_teams"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: {
              p_is_defending_champion?: boolean
              p_name: string
              p_points_to_win?: number
              p_position?: number
              p_tournament_id: string
            }
            Returns: {
              captain_id: string | null
              color: string | null
              created_at: string | null
              current_points: number | null
              id: string
              is_defending_champion: boolean | null
              name: string
              photo_url: string | null
              points_to_win: number | null
              position: number | null
              total_score: number | null
              tournament_id: string
              updated_at: string | null
            }
            SetofOptions: {
              from: "*"
              to: "tournament_teams"
              isOneToOne: true
              isSetofReturn: false
            }
          }
      current_player_id: { Args: never; Returns: string }
      debug_import_course_with_tees: {
        Args: {
          p_city?: string
          p_country?: string
          p_course_name: string
          p_state?: string
          p_tees?: Json
        }
        Returns: Json
      }
      declare_match_absence: {
        Args: { p_note?: string; p_player_match_id: string }
        Returns: Json
      }
      decline_tournament: {
        Args: { p_reason?: string; p_tournament_id: string }
        Returns: Json
      }
      delete_courses_cascade: {
        Args: { p_course_ids: string[] }
        Returns: Json
      }
      delete_current_user_account: { Args: never; Returns: boolean }
      delete_manual_round: { Args: { p_round_id: string }; Returns: boolean }
      delete_playing_group: { Args: { p_group_id: string }; Returns: Json }
      delete_season: { Args: { p_season_id: string }; Returns: Json }
      delete_season_and_dependents: {
        Args: { p_force?: boolean; p_season_id: string }
        Returns: Json
      }
      delete_tournament_cascade: {
        Args: { p_tournament_id: string }
        Returns: undefined
      }
      delete_tournament_team: { Args: { p_team_id: string }; Returns: string }
      draft_assert_season_ready: {
        Args: { p_season_id: string }
        Returns: undefined
      }
      draft_build_teams_and_pool: {
        Args: {
          p_draft_id: string
          p_exclude: string[]
          p_open_buckets: number[]
          p_season_id: string
          p_team_count: number
        }
        Returns: undefined
      }
      draft_current_team: { Args: { p_draft_id: string }; Returns: string }
      draft_order_team_ids: { Args: { p_draft_id: string }; Returns: string[] }
      draft_pick_sequence: {
        Args: { p_draft_id: string }
        Returns: {
          pick_in_round: number
          pick_no: number
          round: number
          team_id: string
        }[]
      }
      draft_picks_made: { Args: { p_draft_id: string }; Returns: number }
      draft_sync_position: {
        Args: { p_draft_id: string }
        Returns: {
          champion_team_id: string | null
          created_at: string | null
          current_pick_index: number | null
          current_round: number | null
          draft_date: string | null
          id: string
          season_id: string
          snake_direction: string | null
          status: string
          team_count: number
          updated_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "drafts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      finalize_best_ball_match: { Args: { p_match_id: string }; Returns: Json }
      finalize_nine_and_nine_week: {
        Args: { p_season_id: string; p_week_number: number }
        Returns: number
      }
      finalize_season_complete: {
        Args: { p_overwrite?: boolean; p_season_id: string }
        Returns: Json
      }
      finalize_season_recap: {
        Args: { p_overwrite?: boolean; p_season_id: string }
        Returns: undefined
      }
      find_or_create_course: {
        Args: {
          p_city?: string
          p_country?: string
          p_name: string
          p_state?: string
        }
        Returns: Json
      }
      fix_player_auth_id_mismatch: {
        Args: {
          new_auth_id: string
          old_player_id: string
          player_email?: string
        }
        Returns: string
      }
      generate_round_robin_pairings: {
        Args: { p_season_id: string; p_total_weeks?: number }
        Returns: Json
      }
      get_active_banner: {
        Args: never
        Returns: {
          auto_hide_duration: number
          id: string
          message: string
          severity: string
          storage_key: string
        }[]
      }
      get_active_players: {
        Args: never
        Returns: {
          created_at: string | null
          date_of_birth: string | null
          discord_handle: string | null
          email: string
          first_name: string | null
          handicap_index: number | null
          id: string
          index: number
          is_active: boolean
          last_name: string | null
          manual_starting_index: number | null
          name: string
          phone: string | null
          profile_photo_url: string | null
          skipped_years: number[]
          tee_time_preference: string | null
          tee_time_preference_note: string | null
          updated_at: string | null
          year_joined: number | null
          years_active: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "players"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_active_season_by_type: {
        Args: { p_season_type: string }
        Returns: {
          created_at: string
          creator: string
          end_date: string
          id: string
          is_active: boolean
          name: string
          season_type: string
          start_date: string
          updated_at: string
        }[]
      }
      get_active_users: {
        Args: { p_hours_ago?: number }
        Returns: {
          email: string
          is_online: boolean
          last_sign_in_at: string
          player_id: string
          player_name: string
          session_created_at: string
          team_name: string
          user_id: string
        }[]
      }
      get_all_courses: {
        Args: never
        Returns: {
          city: string
          country: string
          created_at: string
          id: string
          name: string
          state: string
          updated_at: string
        }[]
      }
      get_all_player_auth_mappings: {
        Args: never
        Returns: {
          auth_user_id: string
          created_at: string
          is_verified: boolean
          linked_at: string
          linked_by: string
          mapping_email: string
          mapping_id: string
          notes: string
          player_email: string
          player_id: string
          player_is_active: boolean
          player_name: string
          player_phone: string
          updated_at: string
        }[]
      }
      get_all_players: {
        Args: never
        Returns: {
          created_at: string | null
          date_of_birth: string | null
          discord_handle: string | null
          email: string
          first_name: string | null
          handicap_index: number | null
          id: string
          index: number
          is_active: boolean
          last_name: string | null
          manual_starting_index: number | null
          name: string
          phone: string | null
          profile_photo_url: string | null
          skipped_years: number[]
          tee_time_preference: string | null
          tee_time_preference_note: string | null
          updated_at: string | null
          year_joined: number | null
          years_active: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "players"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_all_seasons: {
        Args: never
        Returns: {
          end_date: string
          id: string
          is_active: boolean
          name: string
          start_date: string
        }[]
      }
      get_all_unlinked_players: {
        Args: never
        Returns: {
          created_at: string
          date_of_birth: string
          email: string
          id: string
          is_active: boolean
          name: string
          phone: string
          player_index: number
          updated_at: string
          years_active: number
        }[]
      }
      get_auth_id_from_player: {
        Args: { p_player_id: string }
        Returns: string
      }
      get_available_draft_players: {
        Args: {
          p_current_round?: number
          p_draft_id?: string
          p_team_id?: string
        }
        Returns: {
          handicap_index: number
          player_id: string
          player_name: string
          player_position: number
          position_bucket: number
        }[]
      }
      get_b3o4_leaderboard: {
        Args: { p_round_id: string; p_tournament_id: string }
        Returns: Json
      }
      get_best_ball_leaderboard:
        | { Args: { p_season_id?: string }; Returns: Json }
        | {
            Args: { p_round_id?: string; p_tournament_id: string }
            Returns: Json
          }
      get_best_ball_match_result: {
        Args: { p_match_id: string }
        Returns: Json
      }
      get_best_ball_matchups: {
        Args: { p_season_id?: string; p_week?: number }
        Returns: Json
      }
      get_combo_tee_hole_sources: {
        Args: { p_tee_id: string }
        Returns: {
          hole_number: number
          match_status: string
          source_tee_id: string
          source_tee_name: string
          yardage: number
        }[]
      }
      get_course_by_id: { Args: { course_id: string }; Returns: Json }
      get_course_holes:
        | {
            Args: { p_course_id: string; p_tee_id: string }
            Returns: {
              hole_number: number
              par: number
              stroke_index: number
              yardage: number
            }[]
          }
        | {
            Args: { p_tee_id: string }
            Returns: {
              handicap: number
              hole_number: number
              par: number
              yardage: number
            }[]
          }
      get_course_holes_by_course: {
        Args: { p_course_id: string }
        Returns: {
          hole_number: number
          par: number
          stroke_index: number
          yardage: number
        }[]
      }
      get_course_tees: {
        Args: { p_course_id: string; p_gender?: string }
        Returns: {
          back_nine_rating: number
          back_nine_slope: number
          course_id: string
          created_at: string
          front_nine_rating: number
          front_nine_slope: number
          id: string
          name: string
          par_back: number
          par_front: number
          par_total: number
          rating: number
          slope: number
          updated_at: string
        }[]
      }
      get_courses_by_name: {
        Args: { course_names: string[] }
        Returns: {
          city: string | null
          country: string | null
          created_at: string | null
          id: string
          latitude: number | null
          longitude: number | null
          name: string
          opengolf_alias_ids: string[]
          opengolf_course_id: string | null
          state: string | null
          updated_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "courses"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_current_season: {
        Args: never
        Returns: {
          end_date: string
          id: string
          is_active: boolean
          name: string
          start_date: string
        }[]
      }
      get_draft_clock: { Args: { p_draft_id: string }; Returns: Json }
      get_draft_state: { Args: { p_draft_id: string }; Returns: Json }
      get_kp_winners: {
        Args: { p_season_id: string; p_week_number: number }
        Returns: {
          hole_number: number
          player_id: string
          player_name: string
        }[]
      }
      get_latest_document: {
        Args: { p_doc_type: string }
        Returns: {
          doc_type: string
          id: string
          storage_path: string
          title: string
          uploaded_at: string
          version: string
        }[]
      }
      get_linked_players: {
        Args: never
        Returns: {
          auth_user_id: string
          is_verified: boolean
          linked_at: string
          linked_by: string
          mapping_id: string
          notes: string
          player_email: string
          player_id: string
          player_name: string
        }[]
      }
      get_match_details: {
        Args: { p_match_id: string }
        Returns: {
          away_team_id: string
          away_team_name: string
          away_team_score: number
          course_id: string
          course_name: string
          date: string
          home_team_id: string
          home_team_name: string
          home_team_score: number
          id: string
          nine_played: string
          opponent_id: string
          opponent_name: string
          player_id: string
          player_match_id: string
          player_name: string
          season_id: string
          season_name: string
          status: string
          tee_time: string
        }[]
      }
      get_match_edit_history: {
        Args: { p_match_id: string }
        Returns: {
          created_at: string
          edit_reason: string
          edited_by: string
          editor_name: string
          id: string
          match_id: string
          scores_updated: number
        }[]
      }
      get_match_scores: {
        Args: {
          p_match_id: string
          p_round_number?: number
          p_round_type?: string
          p_tournament_id?: string
        }
        Returns: Json
      }
      get_match_statuses: {
        Args: never
        Returns: {
          count: number
          status: string
        }[]
      }
      get_next_upcoming_match: {
        Args: { p_player_id: string }
        Returns: {
          course: string
          date: string
          id: string
          match_id: string
          nine_played: Database["public"]["Enums"]["nine_played"]
          opponent_id: string
          opponent_player_name: string
          opponent_team_name: string
          season_id: string
          season_name: string
          tee_time: string
        }[]
      }
      get_nine_and_nine_division_board: {
        Args: { p_season_id: string; p_week_number: number }
        Returns: {
          division: number
          division_place: number
          division_points: number
          finalized: boolean
          gross: number
          handicap: number
          net: number
          net_to_par: number
          par_thru: number
          player_id: string
          player_name: string
          status: string
          team_name: string
          thru: number
          weekly_score: number
        }[]
      }
      get_nine_hole_rating_data: {
        Args: { p_course_id: string; p_nine_played: string; p_tee_id: string }
        Returns: {
          par: number
          rating: number
          slope: number
        }[]
      }
      get_notification_preferences: {
        Args: { p_player_id: string }
        Returns: {
          general_announcements: boolean
          match_reminders: boolean
          tee_time_changes: boolean
          tournament_updates: boolean
        }[]
      }
      get_player_9h_differentials: {
        Args: { p_player_id: string }
        Returns: {
          adjusted_gross_total: number
          course_name: string
          differential: number
          gross_total: number
          is_historical: boolean
          match_id: string
          nine_played: string
          rating: number
          round_date: string
          slope: number
          tee_name: string
        }[]
      }
      get_player_9h_differentials_as_of: {
        Args: { p_as_of_date: string; p_player_id: string }
        Returns: {
          adjusted_gross_total: number
          course_name: string
          differential: number
          gross_total: number
          is_historical: boolean
          match_id: string
          nine_played: string
          rating: number
          round_date: string
          slope: number
          tee_name: string
        }[]
      }
      get_player_active_tournament_draft: { Args: never; Returns: Json }
      get_player_age_eligible_tee: {
        Args: { p_course_id: string; p_player_id: string; p_season_id: string }
        Returns: string
      }
      get_player_all_rounds: {
        Args: { p_player_id: string }
        Returns: {
          course_name: string
          differential: number
          id: string
          notes: string
          round_date: string
          round_type: string
          score: number
          source: string
        }[]
      }
      get_player_best_ball_matchups: { Args: never; Returns: Json }
      get_player_by_id: {
        Args: { p_player_id: string }
        Returns: {
          created_at: string
          date_of_birth: string
          email: string
          id: string
          index: number
          is_active: boolean
          is_admin: boolean
          name: string
          phone: string
          team_id: string
          updated_at: string
          years_active: number
        }[]
      }
      get_player_details: {
        Args: { p_player_id: string }
        Returns: {
          current_season_stats: Json
          match_history: Json[]
          profile: Json
          seasons: Json[]
        }[]
      }
      get_player_handicap_card: {
        Args: { p_player_id: string }
        Returns: {
          adjusted_gross_total: number
          course_id: string
          course_name: string
          differential: number
          gross_total: number
          is_historical: boolean
          match_id: string
          nine_played: string
          round_date: string
          tee_id: string
          tee_name: string
        }[]
      }
      get_player_id_from_auth: {
        Args: { p_auth_user_id: string }
        Returns: string
      }
      get_player_index_breakdown: {
        Args: { p_player_id: string }
        Returns: Json
      }
      get_player_last_20_gross: {
        Args: { p_player_id: string }
        Returns: {
          adjusted_gross_total: number
          course_id: string
          course_name: string
          gross_total: number
          is_historical: boolean
          match_id: string
          nine_played: string
          round_date: string
          tee_id: string
          tee_name: string
        }[]
      }
      get_player_last_20_gross_as_of: {
        Args: { p_as_of_date: string; p_player_id: string }
        Returns: {
          adjusted_gross_total: number
          course_id: string
          course_name: string
          gross_total: number
          is_historical: boolean
          match_id: string
          nine_played: string
          round_date: string
          tee_id: string
          tee_name: string
        }[]
      }
      get_player_leaderboard: {
        Args: { season_id_param: string }
        Returns: {
          average_gross_score: number
          average_net_score: number
          average_points: number
          first_half_absences: number
          low_gross_score: number
          low_net_score: number
          matches_played: number
          matches_won: number
          overall_rank: number
          player_id: string
          player_name: string
          second_half_absences: number
          team_id: string
          team_name: string
          team_position: number
          times_absent: number
          total_points: number
        }[]
      }
      get_player_manual_rounds: {
        Args: { p_player_id: string }
        Returns: {
          course_id: string
          course_name: string
          created_at: string
          differential: number
          holes_played: number
          id: string
          nine_played: string
          notes: string
          player_id: string
          round_date: string
          round_type: string
          score: number
          slope_rating: number
          tee_color: string
          tee_id: string
          tee_name: string
          tee_rating: number
        }[]
      }
      get_player_match_by_id: {
        Args: { p_player_match_id: string }
        Returns: Json
      }
      get_player_match_scorecard: {
        Args: { p_player_match_id: string }
        Returns: Json
      }
      get_player_match_scores: {
        Args: { p_player_match_id: string }
        Returns: {
          id: string
          o_hole1: number
          o_hole2: number
          o_hole3: number
          o_hole4: number
          o_hole5: number
          o_hole6: number
          o_hole7: number
          o_hole8: number
          o_hole9: number
          p_hole1: number
          p_hole2: number
          p_hole3: number
          p_hole4: number
          p_hole5: number
          p_hole6: number
          p_hole7: number
          p_hole8: number
          p_hole9: number
          updated_at: string
        }[]
      }
      get_player_matches_by_id: {
        Args: { p_player_id: string; p_season_id?: string }
        Returns: {
          course_id: string
          course_name: string
          created_at: string
          date: string
          gross_score: number
          id: string
          match_id: string
          net_score: number
          nine_played: string
          opponent_gross_score: number
          opponent_handicap: number
          opponent_id: string
          opponent_name: string
          opponent_net_score: number
          opponent_points: number
          opponent_team_id: string
          opponent_team_name: string
          opponent_tee_id: string
          player_handicap: number
          player_id: string
          player_name: string
          player_team_id: string
          player_team_name: string
          player_tee_id: string
          points: number
          position: number
          season_id: string
          season_name: string
          status: string
          tee_time: string
          updated_at: string
          week_number: number
        }[]
      }
      get_player_matches_by_week: {
        Args: { p_season_id: string; p_week_number: number }
        Returns: {
          away_team_name: string
          course_name: string
          date: string
          home_team_name: string
          id: string
          match_id: string
          nine_played: string
          opponent_absent: boolean
          opponent_handicap: number
          opponent_id: string
          opponent_name: string
          opponent_tee_name: string
          player_absent: boolean
          player_handicap: number
          player_id: string
          player_name: string
          player_tee_name: string
          status: string
          tee_time: string
          week_number: number
        }[]
      }
      get_player_matches_for_match: {
        Args: { p_match_id: string }
        Returns: {
          adjusted_gross_score: number
          away_team_id: string
          course_id: string
          course_name: string
          created_at: string
          gross_score: number
          home_team_id: string
          id: string
          match_date: string
          match_id: string
          match_status: string
          net_score: number
          nine_played: string
          opponent_absent: boolean
          opponent_adjusted_gross_score: number
          opponent_gross_score: number
          opponent_handicap: number
          opponent_id: string
          opponent_name: string
          opponent_net_score: number
          opponent_points: number
          opponent_profile_photo_url: string
          opponent_team_id: string
          opponent_tee_id: string
          opponent_tee_name: string
          player_absent: boolean
          player_handicap: number
          player_id: string
          player_name: string
          player_profile_photo_url: string
          player_tee_id: string
          points: number
          pos: number
          scorecard_image_url: string
          season_id: string
          team_id: string
          tee_name: string
          tee_time: string
          updated_at: string
          week_number: number
        }[]
      }
      get_player_names_for_auth: {
        Args: { p_auth_ids: string[] }
        Returns: {
          auth_user_id: string
          player_name: string
        }[]
      }
      get_player_next_match: {
        Args: { p_player_id: string }
        Returns: {
          course_id: string
          course_name: string
          date: string
          id: string
          match_id: string
          nine_played: string
          opponent_handicap: number
          opponent_id: string
          opponent_name: string
          opponent_team_id: string
          opponent_team_name: string
          player_handicap: number
          player_id: string
          player_name: string
          position: number
          status: string
          team_id: string
          team_name: string
          tee_id: string
          tee_time: string
        }[]
      }
      get_player_reference_counts: {
        Args: { p_player_id: string }
        Returns: Json
      }
      get_player_round: {
        Args: {
          p_match_id: string
          p_nine_played?: string
          p_player_id: string
          p_round_number?: number
          p_round_type?: string
          p_tournament_id?: string
        }
        Returns: Json
      }
      get_player_season_signup: {
        Args: { p_season_id: string }
        Returns: {
          amount_paid: number
          created_at: string
          id: string
          paid_in_full: boolean
          player_id: string
          season_id: string
          signed_up_at: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "season_signups"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      get_player_side_games: {
        Args: { p_season_id?: string }
        Returns: {
          amount_paid: number | null
          created_at: string
          has_paid: boolean | null
          in_kp_game: boolean
          in_pot_game: boolean
          player_id: string
          season_id: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "player_side_games"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_player_team_info: {
        Args: { p_player_id: string }
        Returns: {
          player_position: number
          team_id: string
          team_name: string
        }[]
      }
      get_player_tee_eligibility_info: {
        Args: { p_player_id: string; p_season_id: string }
        Returns: {
          current_age: number
          current_preference: string
          current_preference_position_group: number
          current_preference_tee_id: string
          eligible_age_overrides: Json
          preference_locked: boolean
          uses_age_adjusted: boolean
        }[]
      }
      get_player_tee_for_match: {
        Args: {
          p_course_id: string
          p_player_id: string
          p_position: number
          p_season_id: string
        }
        Returns: string
      }
      get_player_tournament_decline: {
        Args: { p_tournament_id: string }
        Returns: Json
      }
      get_player_tournament_differentials: {
        Args: { p_player_id: string; p_season_id: string }
        Returns: {
          differential_18h: number
          differential_9h_eq: number
          gross_total: number
          rating: number
          round_date: string
          score_multiplier: number
          slope: number
          tournament_name: string
          tournament_score_id: string
        }[]
      }
      get_player_tournament_differentials_as_of: {
        Args: { p_as_of_date: string; p_player_id: string; p_season_id: string }
        Returns: {
          differential_18h: number
          differential_9h_eq: number
          gross_total: number
          rating: number
          round_date: string
          score_multiplier: number
          slope: number
          tournament_name: string
          tournament_score_id: string
        }[]
      }
      get_player_tournament_handicap_card: {
        Args: { p_player_id: string; p_season_id?: string }
        Returns: {
          course_nickname: string
          differential_9h: number
          gross_score: number
          is_used: boolean
          rating: number
          round_date: string
          row_id: string
          slope: number
          source: string
          times_counted: number
          total_copies: number
          tournament_name: string
        }[]
      }
      get_player_tournament_signup: {
        Args: { p_tournament_id: string }
        Returns: Json
      }
      get_playing_group_scorecard: {
        Args: { p_group_id: string }
        Returns: Json
      }
      get_playing_groups: {
        Args: { p_round_id: string; p_tournament_id: string }
        Returns: Json
      }
      get_playoff_bracket: { Args: { p_season_id?: string }; Returns: Json }
      get_random_draw_games: {
        Args: { p_round_id: string }
        Returns: {
          best_of_count: number
          created_at: string
          id: string
          name: string
          scoring_mode: string
          team_size: number
          visible_to_players: boolean
        }[]
      }
      get_random_draw_teams: { Args: { p_game_id: string }; Returns: Json }
      get_round_field_scores: { Args: { p_round_id: string }; Returns: Json }
      get_round_player_tees: { Args: { p_round_id: string }; Returns: Json }
      get_round_tees: { Args: { p_round_id: string }; Returns: Json }
      get_round_tees_for_tournament: {
        Args: { p_tournament_id: string }
        Returns: {
          id: string
          name: string
          par_total: number
          rating: number
          slope: number
        }[]
      }
      get_season_default_tees: {
        Args: { p_season_id: string }
        Returns: {
          course_id: string
          course_name: string
          position_group: number
          tee_id: string
          tee_name: string
        }[]
      }
      get_season_signups: {
        Args: { p_season_id: string }
        Returns: {
          paid_in_full: boolean
          player_id: string
          player_name: string
          signed_up_at: string
          signup_id: string
        }[]
      }
      get_season_tee_age_overrides: {
        Args: { p_season_id: string }
        Returns: {
          course_id: string
          course_name: string
          id: string
          min_age: number
          priority: number
          tee_id: string
          tee_name: string
          tee_rating: number
          tee_slope: number
        }[]
      }
      get_season_tee_mappings: {
        Args: { p_season_id: string }
        Returns: {
          course_id: string
          course_name: string
          position_group: number
          tee_id: string
          tee_name: string
          tee_rating: number
          tee_slope: number
        }[]
      }
      get_season_tee_prefs_admin: {
        Args: { p_season_id: string }
        Returns: {
          player_id: string
          preferred_tee_id: string
          preferred_tee_name: string
          use_age_adjusted_tee: boolean
        }[]
      }
      get_session_match_team_colors: {
        Args: { p_session_match_id: string }
        Returns: {
          away_team_color: string
          away_team_id: string
          away_team_name: string
          home_team_color: string
          home_team_id: string
          home_team_name: string
        }[]
      }
      get_skins_games: {
        Args: { p_round_id: string }
        Returns: {
          id: string
          name: string
          player_ids: string[]
          visible_to_players: boolean
        }[]
      }
      get_team_drafted_buckets: {
        Args: { p_draft_id: string; p_team_id: string }
        Returns: number[]
      }
      get_team_leaderboard: {
        Args: { season_id_param?: string }
        Returns: {
          average_points: number
          matches_played: number
          player_count: number
          season_id: string
          team_id: string
          team_name: string
          total_points: number
        }[]
      }
      get_team_live_scorecard: {
        Args: { p_round_id: string; p_team_id: string }
        Returns: Json
      }
      get_team_scorecard_b3o4: {
        Args: { p_round_id: string; p_team_id: string }
        Returns: Json
      }
      get_tee_data: {
        Args: { p_course_id: string; p_tee_color?: string }
        Returns: {
          color: string
          course_id: string
          created_at: string
          id: string
          name: string
          rating: number
          slope: number
          updated_at: string
        }[]
      }
      get_tees_by_course_and_color: {
        Args: { p_color: string; p_course_id: string }
        Returns: {
          color: string
          course_id: string
          id: string
          rating: number
          slope: number
        }[]
      }
      get_tees_by_course_ids: {
        Args: { p_course_ids: string[] }
        Returns: {
          course_id: string
          id: string
          name: string
          par_total: number
          rating: number
          slope: number
        }[]
      }
      get_tees_for_hcp_preview: {
        Args: { p_course_id: string }
        Returns: {
          back_nine_rating: number
          back_nine_slope: number
          front_nine_rating: number
          front_nine_slope: number
          gender: string
          id: string
          name: string
          par_back: number
          par_front: number
          par_total: number
          rating: number
          slope: number
        }[]
      }
      get_tournament_days_with_sessions: {
        Args: { p_tournament_id: string }
        Returns: {
          course_id: string
          course_name: string
          created_at: string
          date: string
          day_id: string
          day_number: number
          sessions: Json
          tournament_id: string
          updated_at: string
        }[]
      }
      get_tournament_declines: {
        Args: { p_tournament_id: string }
        Returns: {
          decline_id: string
          declined_at: string
          player_id: string
          player_name: string
          reason: string
        }[]
      }
      get_tournament_draft_state: {
        Args: { p_tournament_id: string }
        Returns: Json
      }
      get_tournament_format_config: {
        Args: { p_tournament_id: string }
        Returns: {
          individual_config: Json
          team_config: Json
        }[]
      }
      get_tournament_registration_status: {
        Args: { p_tournament_id: string }
        Returns: Json
      }
      get_tournament_signups: {
        Args: { p_tournament_id: string }
        Returns: {
          amount_paid: number
          paid_in_full: boolean
          player_id: string
          player_index: number
          player_name: string
          signed_up_at: string
          signup_id: string
        }[]
      }
      get_tournament_standings: {
        Args: { p_tournament_id: string }
        Returns: {
          current_points: number
          has_clinched: boolean
          is_defending_champion: boolean
          matches_lost: number
          matches_played: number
          matches_tied: number
          matches_won: number
          points_to_win: number
          team_id: string
          team_name: string
        }[]
      }
      get_tournament_teams_with_players: {
        Args: { p_tournament_id: string }
        Returns: {
          player_id: string
          player_index: number
          player_name: string
          player_position: number
          team_captain_id: string
          team_id: string
          team_name: string
        }[]
      }
      get_unlinked_players: {
        Args: never
        Returns: {
          created_at: string
          email: string
          id: string
          is_active: boolean
          name: string
          phone: string
          updated_at: string
        }[]
      }
      get_unread_notification_count: {
        Args: { p_player_id: string }
        Returns: number
      }
      get_user_activity_summary: {
        Args: never
        Returns: {
          total_users: number
          users_active_this_week: number
          users_active_today: number
          users_online_now: number
        }[]
      }
      get_website_feedback: {
        Args: { p_limit?: number }
        Returns: {
          category: string
          created_at: string
          email: string
          id: string
          ip_hash: string
          message: string
          metadata: Json
          player_id: string
          player_name: string
          user_agent: string
          user_id: string
        }[]
      }
      handle_player_auth_mappings_merge: {
        Args: {
          p_preferred_auth_user_id?: string
          p_source_id: string
          p_target_id: string
        }
        Returns: Json
      }
      hr_advance_session_winners: {
        Args: {
          p_date?: string
          p_hole_numbers?: number[]
          p_name?: string
          p_session_number: number
          p_tournament_id: string
          p_winners_count?: number
        }
        Returns: Json
      }
      hr_build_teams_by_tee_time: {
        Args: {
          p_assignments?: Json
          p_date: string
          p_method?: string
          p_overwrite?: boolean
          p_threshold_time?: string
          p_tournament_id: string
        }
        Returns: Json
      }
      hr_create_round: {
        Args: {
          p_course_id?: string
          p_date: string
          p_hole_numbers?: number[]
          p_name?: string
          p_session_number: number
          p_tournament_id: string
          p_winners_count?: number
        }
        Returns: Json
      }
      hr_create_team: {
        Args: { p_name: string; p_tournament_id: string }
        Returns: {
          captain_id: string | null
          color: string | null
          created_at: string | null
          current_points: number | null
          id: string
          is_defending_champion: boolean | null
          name: string
          photo_url: string | null
          points_to_win: number | null
          position: number | null
          total_score: number | null
          tournament_id: string
          updated_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "tournament_teams"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      hr_delete_round: { Args: { p_round_id: string }; Returns: Json }
      hr_delete_team: { Args: { p_team_id: string }; Returns: Json }
      hr_get_tee_time_split_preview: {
        Args: {
          p_date: string
          p_threshold_time?: string
          p_tournament_id: string
        }
        Returns: {
          player_handicap: number
          player_id: string
          player_name: string
          reason: string
          suggested_round_id: string
          suggested_round_number: number
          suggested_session_number: number
          tee_time: string
          tournament_player_id: string
        }[]
      }
      hr_rename_team: {
        Args: { p_name: string; p_team_id: string }
        Returns: {
          captain_id: string | null
          color: string | null
          created_at: string | null
          current_points: number | null
          id: string
          is_defending_champion: boolean | null
          name: string
          photo_url: string | null
          points_to_win: number | null
          position: number | null
          total_score: number | null
          tournament_id: string
          updated_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "tournament_teams"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      hr_set_player_team: {
        Args: { p_team_id: string; p_tournament_player_id: string }
        Returns: {
          best_ball_team_id: number | null
          created_at: string | null
          ghost_for_team_id: string | null
          id: string
          index_override: number | null
          is_active: boolean
          player_id: string
          position: number | null
          team_id: string | null
          tee_id: string | null
          total_score: number | null
          tournament_id: string
          updated_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "tournament_players"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      hr_set_round_teams: {
        Args: { p_round_id: string; p_team_ids: string[] }
        Returns: Json
      }
      hr_set_team_advancement: {
        Args: {
          p_advanced: boolean
          p_notes?: string
          p_round_id: string
          p_team_id: string
        }
        Returns: {
          advanced: boolean | null
          advancement_notes: string | null
          created_at: string
          eliminated_at_hole: number | null
          eliminated_at_round: number | null
          finishing_position: number | null
          id: string
          round_id: string
          team_id: string
          tee_time: string | null
        }
        SetofOptions: {
          from: "*"
          to: "tournament_round_teams"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      hr_set_team_finishing_position: {
        Args: {
          p_notes?: string
          p_position: number
          p_round_id: string
          p_team_id: string
        }
        Returns: {
          advanced: boolean | null
          advancement_notes: string | null
          created_at: string
          eliminated_at_hole: number | null
          eliminated_at_round: number | null
          finishing_position: number | null
          id: string
          round_id: string
          team_id: string
          tee_time: string | null
        }
        SetofOptions: {
          from: "*"
          to: "tournament_round_teams"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      hr_set_team_hole_elimination: {
        Args: {
          p_hole_number: number
          p_notes?: string
          p_round_id: string
          p_team_id: string
        }
        Returns: {
          advanced: boolean | null
          advancement_notes: string | null
          created_at: string
          eliminated_at_hole: number | null
          eliminated_at_round: number | null
          finishing_position: number | null
          id: string
          round_id: string
          team_id: string
          tee_time: string | null
        }
        SetofOptions: {
          from: "*"
          to: "tournament_round_teams"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      hr_set_team_photo: {
        Args: { p_photo_url: string; p_team_id: string }
        Returns: undefined
      }
      hr_update_round: {
        Args: {
          p_clear_course?: boolean
          p_clear_holes?: boolean
          p_clear_name?: boolean
          p_clear_session?: boolean
          p_clear_winners?: boolean
          p_course_id?: string
          p_date?: string
          p_hole_numbers?: number[]
          p_name?: string
          p_round_id: string
          p_session_number?: number
          p_winners_count?: number
        }
        Returns: undefined
      }
      hr_upsert_team_score: {
        Args: {
          p_hole_scores: Json
          p_notes?: string
          p_round_id: string
          p_team_id: string
        }
        Returns: {
          created_at: string
          gross_total: number | null
          hole_scores: Json
          id: string
          net_total: number | null
          notes: string | null
          round_id: string
          team_id: string
          tournament_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "horse_race_scores"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      import_course_with_tees: {
        Args: {
          p_city?: string
          p_country?: string
          p_course_name: string
          p_state?: string
          p_tees?: Json
        }
        Returns: Json
      }
      import_course_with_tees_fixed: {
        Args: {
          p_city?: string
          p_country?: string
          p_course_name: string
          p_state?: string
          p_tees?: Json
        }
        Returns: Json
      }
      import_detailed_course_data: {
        Args: { p_csv_data: string; p_overwrite?: boolean }
        Returns: Json
      }
      import_historical_tournament_9h_score:
        | {
            Args: {
              p_course_nickname: string
              p_differential: number
              p_gross_score: number
              p_player_name: string
              p_rating: number
              p_round_number: number
              p_season_name?: string
              p_slope: number
            }
            Returns: Json
          }
        | {
            Args: {
              p_course_nickname: string
              p_differential: number
              p_gross_score: number
              p_player_alias?: string
              p_player_name: string
              p_rating: number
              p_round_number: number
              p_season_name?: string
              p_slope: number
            }
            Returns: Json
          }
      import_historical_tournament_9h_scores_batch: {
        Args: { p_scores: Json }
        Returns: Json
      }
      import_historical_tournament_9h_scores_by_id_batch: {
        Args: { p_scores: Json }
        Returns: Json
      }
      import_historical_tournament_score: {
        Args: {
          p_course_name: string
          p_gross_score: number
          p_handicap: number
          p_net_score: number
          p_player_name: string
          p_season_name: string
          p_tee_name: string
          p_tournament_date: string
          p_tournament_name: string
        }
        Returns: Json
      }
      import_historical_tournament_scores_batch: {
        Args: { p_scores: Json }
        Returns: Json
      }
      import_season_teams_to_tournament: {
        Args: { p_tournament_id: string }
        Returns: Json
      }
      import_team_season_recap_csv: {
        Args: {
          p_csv: string
          p_overwrite?: boolean
          p_season_id: string
          p_skip_unknown?: boolean
        }
        Returns: Json
      }
      initialize_draft: {
        Args: { p_season_id: string; p_team_count: number }
        Returns: Json
      }
      insert_tournament_session_match: {
        Args: {
          p_away_team_id: string
          p_course_id?: string
          p_home_team_id: string
          p_match_format: string
          p_metadata?: Json
          p_points_per_match?: number
          p_sequence_number: number
          p_tee_time?: string
          p_tournament_day_id: string
          p_tournament_id: string
          p_tournament_session_id: string
        }
        Returns: {
          away_team_id: string
          course_id: string | null
          created_at: string
          home_team_id: string
          id: string
          match_format: string
          metadata: Json
          points_per_match: number
          sequence_number: number
          tee_time: string | null
          tournament_day_id: string
          tournament_id: string
          tournament_session_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "tournament_session_matches"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      is_admin:
        | { Args: never; Returns: boolean }
        | { Args: { p_player_id: string }; Returns: boolean }
      is_app_admin: { Args: never; Returns: boolean }
      is_auth_admin: { Args: { p_auth_user_id: string }; Returns: boolean }
      is_player_admin: { Args: { player_id_param: string }; Returns: boolean }
      jsonb_object_length: { Args: { j: Json }; Returns: number }
      league_setting: {
        Args: { p_default: Json; p_path: string[] }
        Returns: Json
      }
      league_setting_int: {
        Args: { p_default: number; p_path: string[] }
        Returns: number
      }
      league_setting_numeric: {
        Args: { p_default: number; p_path: string[] }
        Returns: number
      }
      league_setting_text: {
        Args: { p_default: string; p_path: string[] }
        Returns: string
      }
      link_player_to_auth:
        | {
            Args: {
              p_auth_user_id: string
              p_email?: string
              p_linked_by?: string
              p_notes?: string
              p_player_id: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_auth_user_id: string
              p_linked_by?: string
              p_notes?: string
              p_player_id: string
            }
            Returns: boolean
          }
      lock_tee_preferences_for_season: {
        Args: { p_season_id: string }
        Returns: number
      }
      lock_tournament_handicaps_as_of: {
        Args: { p_tournament_id: string; p_week_number: number }
        Returns: Json
      }
      make_draft_pick: {
        Args: {
          p_draft_id: string
          p_picked_by: string
          p_player_id: string
          p_team_id: string
        }
        Returns: Json
      }
      make_tournament_draft_pick: {
        Args: { p_draft_id: string; p_draft_player_id: string }
        Returns: Json
      }
      mark_all_notifications_read: {
        Args: { p_player_id: string }
        Returns: number
      }
      mark_both_absent: { Args: { p_player_match_id: string }; Returns: Json }
      mark_notification_read: {
        Args: { p_notification_id: string }
        Returns: undefined
      }
      mark_player_absent: {
        Args: { p_is_opponent?: boolean; p_player_match_id: string }
        Returns: Json
      }
      match_absent_points: { Args: { p_match_id: string }; Returns: number }
      match_is_nine_and_nine: { Args: { p_match_id: string }; Returns: boolean }
      merge_players: {
        Args: {
          p_dry_run?: boolean
          p_field_overrides?: Json
          p_preferred_auth_user_id?: string
          p_source_player_id: string
          p_target_player_id: string
        }
        Returns: Json
      }
      nine_and_nine_hole_points: {
        Args: { p_other_net: number; p_own_net: number; p_points: number }
        Returns: number
      }
      nine_and_nine_place_points: { Args: { p_place: number }; Returns: number }
      populate_individual_matches_for_week: {
        Args: { p_pairings: Json; p_season_id: string; p_week_number: number }
        Returns: number
      }
      populate_player_matches_for_match: {
        Args: {
          p_first_tee_time?: string
          p_match_id: string
          p_nine_to_play?: string
          p_position_nines?: Json
          p_tee_time_gap_minutes?: number
        }
        Returns: Json
      }
      populate_player_matches_for_week: {
        Args: {
          p_first_tee_time?: string
          p_nine_to_play?: string
          p_position_nines?: Json
          p_season_id?: string
          p_tee_time_gap_minutes?: number
          p_week_number: number
        }
        Returns: Json
      }
      preview_delete_season: { Args: { p_season_id: string }; Returns: Json }
      preview_test_season_reset: {
        Args: { p_season_id: string }
        Returns: Json
      }
      randomize_team_order: { Args: { p_season_id: string }; Returns: Json }
      randomize_tournament_draft_order: {
        Args: { p_draft_id: string }
        Returns: Json
      }
      recalculate_handicaps_for_date: {
        Args: { p_date: string }
        Returns: Json
      }
      recalculate_match_points: {
        Args: { p_match_id: string }
        Returns: undefined
      }
      recalculate_player_match_handicaps: {
        Args: { p_match_id: string }
        Returns: Json
      }
      recalculate_season_match_handicaps: {
        Args: { p_season_id: string }
        Returns: Json
      }
      recalculate_season_rankings: {
        Args: { p_season_id: string }
        Returns: undefined
      }
      refresh_player_season_recap: {
        Args: { p_season_id: string }
        Returns: undefined
      }
      refresh_player_season_recap_impl: {
        Args: { p_season_id: string }
        Returns: undefined
      }
      refresh_player_season_recap_safe: {
        Args: { p_season_id: string }
        Returns: undefined
      }
      refresh_player_season_statistics: {
        Args: { p_player_id: string; p_season_id: string }
        Returns: undefined
      }
      refresh_player_statistics_base: {
        Args: { p_player_id: string }
        Returns: undefined
      }
      remove_player_from_group: {
        Args: { p_group_id: string; p_player_id: string }
        Returns: Json
      }
      remove_players_from_tournament: {
        Args: { p_tournament_id: string; p_tournament_player_ids: string[] }
        Returns: {
          deleted_count: number
        }[]
      }
      remove_scorecard_image_url: {
        Args: { p_player_match_id: string }
        Returns: undefined
      }
      remove_tournament_players_from_team: {
        Args: { p_tournament_id: string; p_tournament_player_ids: string[] }
        Returns: {
          updated_count: number
        }[]
      }
      reopen_player_match: {
        Args: { p_player_match_id: string }
        Returns: Json
      }
      reorder_all_draft_teams_by_index: {
        Args: { p_draft_id: string }
        Returns: undefined
      }
      reorder_team_positions_by_index: {
        Args: { p_season_id?: string; p_team_id: string }
        Returns: Json
      }
      replace_team_player: {
        Args: {
          p_new_player_id: string
          p_old_player_id: string
          p_season_id: string
          p_team_id: string
        }
        Returns: Json
      }
      repopulate_season_match_tees: {
        Args: { p_season_id: string }
        Returns: Json
      }
      reset_test_season: { Args: { p_season_id: string }; Returns: Json }
      reset_tournament_draft: {
        Args: { p_tournament_id: string }
        Returns: Json
      }
      resolve_player_round_tee: {
        Args: {
          p_player_id: string
          p_round_id: string
          p_tournament_id: string
        }
        Returns: string
      }
      save_match_scores: {
        Args: {
          p_away_team_id: string
          p_handicap_format: string
          p_hole_scores: Json
          p_home_team_id: string
          p_match_format: string
          p_match_result: Json
          p_player_scores: Json
          p_session_match_id: string
          p_tournament_id: string
        }
        Returns: Json
      }
      save_player_match_scores: {
        Args: { p_player_match_id: string; p_scores: Json }
        Returns: Json
      }
      save_session_match_scores: {
        Args: { p_player_scores: Json; p_session_match_id: string }
        Returns: Json
      }
      save_team: {
        Args: {
          p_name: string
          p_players: Json
          p_season_id: string
          p_team_id: string
        }
        Returns: Json
      }
      schedule_draft: {
        Args: {
          p_draft_date: string
          p_season_id: string
          p_team_count: number
        }
        Returns: Json
      }
      schedule_draft_with_champion: {
        Args: {
          p_champion_players: Json
          p_draft_date: string
          p_season_id: string
          p_team_count: number
        }
        Returns: Json
      }
      schedule_tournament_draft:
        | { Args: { p_tournament_id: string }; Returns: Json }
        | {
            Args: { p_ghost_buckets?: string[]; p_tournament_id: string }
            Returns: Json
          }
      season_close_date: { Args: { p_season_id: string }; Returns: string }
      send_draft_start_reminders: { Args: never; Returns: undefined }
      set_active_players: { Args: { p_player_ids: string[] }; Returns: Json }
      set_kp_winners: {
        Args: { p_season_id: string; p_week_number: number; p_winners: Json }
        Returns: undefined
      }
      set_player_score: {
        Args: {
          p_course_id: string
          p_hole_number: number
          p_match_id: string
          p_nine_played?: string
          p_opponent_id: string
          p_player_id: string
          p_round_number?: number
          p_round_type?: string
          p_score: number
          p_tee_id: string
          p_tournament_id?: string
        }
        Returns: Json
      }
      set_player_side_games:
        | {
            Args: {
              p_in_kp_game?: boolean
              p_in_pot_game?: boolean
              p_player_id: string
            }
            Returns: {
              amount_paid: number | null
              created_at: string
              has_paid: boolean | null
              in_kp_game: boolean
              in_pot_game: boolean
              player_id: string
              season_id: string
              updated_at: string
            }
            SetofOptions: {
              from: "*"
              to: "player_side_games"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: {
              p_amount_paid?: number
              p_has_paid?: boolean
              p_in_kp_game?: boolean
              p_in_pot_game?: boolean
              p_player_id: string
            }
            Returns: {
              amount_paid: number | null
              created_at: string
              has_paid: boolean | null
              in_kp_game: boolean
              in_pot_game: boolean
              player_id: string
              season_id: string
              updated_at: string
            }
            SetofOptions: {
              from: "*"
              to: "player_side_games"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: {
              p_amount_paid?: number
              p_has_paid?: boolean
              p_in_kp_game?: boolean
              p_in_pot_game?: boolean
              p_player_id: string
              p_season_id: string
            }
            Returns: {
              amount_paid: number | null
              created_at: string
              has_paid: boolean | null
              in_kp_game: boolean
              in_pot_game: boolean
              player_id: string
              season_id: string
              updated_at: string
            }[]
            SetofOptions: {
              from: "*"
              to: "player_side_games"
              isOneToOne: false
              isSetofReturn: true
            }
          }
      set_tournament_draft_ghost: {
        Args: { p_draft_player_id: string; p_ghost_player_id: string }
        Returns: Json
      }
      set_tournament_exclude_from_index: {
        Args: { p_exclude: boolean; p_tournament_id: string }
        Returns: undefined
      }
      sign_up_for_season: {
        Args: { p_season_id: string }
        Returns: {
          amount_paid: number
          created_at: string
          id: string
          paid_in_full: boolean
          player_id: string
          season_id: string
          signed_up_at: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "season_signups"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      sign_up_for_tournament: {
        Args: { p_tournament_id: string }
        Returns: Json
      }
      snapshot_season_end_indexes: {
        Args: { p_season_id: string }
        Returns: number
      }
      start_tournament_draft: { Args: { p_draft_id: string }; Returns: Json }
      start_week: {
        Args: { p_season_id?: string; p_week_number: number }
        Returns: Json
      }
      storage_profile_photo_player_id: {
        Args: { p_object_name: string }
        Returns: string
      }
      submit_feedback: {
        Args: {
          p_category?: string
          p_email?: string
          p_ip_hash?: string
          p_message: string
          p_metadata?: Json
          p_player_id?: string
          p_player_name?: string
          p_source?: string
          p_user_agent?: string
        }
        Returns: undefined
      }
      submit_playing_group: { Args: { p_group_id: string }; Returns: Json }
      sync_nine_and_nine_week: {
        Args: { p_season_id: string; p_week_number: number }
        Returns: number
      }
      toggle_tournament_visibility: {
        Args: { p_is_hidden: boolean; p_tournament_id: string }
        Returns: undefined
      }
      undecline_tournament: { Args: { p_tournament_id: string }; Returns: Json }
      undo_last_pick: { Args: { p_draft_id: string }; Returns: Json }
      unlink_player_from_auth:
        | {
            Args: {
              p_mapping_id: string
              p_reason?: string
              p_unlinked_by?: string
            }
            Returns: Json
          }
        | { Args: { p_player_id: string }; Returns: boolean }
      unmark_player_absent: {
        Args: { p_is_opponent?: boolean; p_player_match_id: string }
        Returns: Json
      }
      update_adjusted_gross_score: {
        Args: { p_player_match_id: string }
        Returns: undefined
      }
      update_adjusted_gross_scores: {
        Args: { p_player_match_id: string }
        Returns: undefined
      }
      update_all_player_indexes: {
        Args: never
        Returns: {
          new_index: number
          player_id: string
          player_name: string
          updated: boolean
        }[]
      }
      update_banner_message: {
        Args: {
          p_auto_hide_duration: number
          p_end_date: string
          p_id: string
          p_is_active: boolean
          p_message: string
          p_severity: string
          p_start_date: string
          p_storage_key: string
        }
        Returns: {
          auto_hide_duration: number | null
          created_at: string
          created_by: string | null
          end_date: string | null
          id: string
          is_active: boolean
          message: string
          severity: string
          start_date: string | null
          storage_key: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "banner_messages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      update_manual_round: {
        Args: {
          p_course_id?: string
          p_notes?: string
          p_round_date?: string
          p_round_id: string
          p_round_type?: string
          p_score?: number
          p_slope_rating?: number
          p_tee_rating?: number
        }
        Returns: boolean
      }
      update_match_points: {
        Args: {
          p_opponent_points: number
          p_player_match_id: string
          p_player_points: number
        }
        Returns: Json
      }
      update_match_status: {
        Args: { p_match_id: string; p_status: string }
        Returns: Json
      }
      update_notification_preferences: {
        Args: {
          p_general_announcements?: boolean
          p_match_reminders?: boolean
          p_player_id: string
          p_tee_time_changes?: boolean
          p_tournament_updates?: boolean
        }
        Returns: Json
      }
      update_own_profile:
        | {
            Args: {
              p_date_of_birth?: string
              p_discord_handle?: string
              p_email?: string
              p_name?: string
              p_phone?: string
              p_profile_photo_url?: string
              p_tee_time_preference?: string
              p_tee_time_preference_note?: string
              p_year_joined?: number
            }
            Returns: {
              created_at: string | null
              date_of_birth: string | null
              discord_handle: string | null
              email: string
              first_name: string | null
              handicap_index: number | null
              id: string
              index: number
              is_active: boolean
              last_name: string | null
              manual_starting_index: number | null
              name: string
              phone: string | null
              profile_photo_url: string | null
              skipped_years: number[]
              tee_time_preference: string | null
              tee_time_preference_note: string | null
              updated_at: string | null
              year_joined: number | null
              years_active: number | null
            }[]
            SetofOptions: {
              from: "*"
              to: "players"
              isOneToOne: false
              isSetofReturn: true
            }
          }
        | {
            Args: {
              p_date_of_birth?: string
              p_discord_handle?: string
              p_name?: string
              p_phone?: string
              p_years_active?: number
            }
            Returns: {
              created_at: string | null
              date_of_birth: string | null
              discord_handle: string | null
              email: string
              first_name: string | null
              handicap_index: number | null
              id: string
              index: number
              is_active: boolean
              last_name: string | null
              manual_starting_index: number | null
              name: string
              phone: string | null
              profile_photo_url: string | null
              skipped_years: number[]
              tee_time_preference: string | null
              tee_time_preference_note: string | null
              updated_at: string | null
              year_joined: number | null
              years_active: number | null
            }[]
            SetofOptions: {
              from: "*"
              to: "players"
              isOneToOne: false
              isSetofReturn: true
            }
          }
      update_player_active_status: {
        Args: { p_is_active: boolean; p_player_id: string }
        Returns: Json
      }
      update_player_index_combined: {
        Args: { p_player_id: string }
        Returns: number
      }
      update_player_index_from_gross: {
        Args: { p_player_id: string }
        Returns: number
      }
      update_player_match_handicaps: {
        Args: {
          p_opponent_handicap: number
          p_player_handicap: number
          p_player_match_id: string
        }
        Returns: boolean
      }
      update_player_match_tee_time: {
        Args: { p_player_match_id: string; p_tee_time: string }
        Returns: {
          id: string
          match_id: string
          opponent_id: string
          player_id: string
          status: string
          tee_time: string
        }[]
      }
      update_player_match_totals: {
        Args: {
          p_gross_score: number
          p_net_score: number
          p_opponent_absent?: boolean
          p_opponent_gross_score: number
          p_opponent_net_score: number
          p_opponent_points: number
          p_player_absent?: boolean
          p_player_match_id: string
          p_points: number
        }
        Returns: Json
      }
      update_player_matches_for_team: {
        Args: { team_id_param: string }
        Returns: undefined
      }
      update_player_score: {
        Args: {
          p_hole_number: number
          p_is_player: boolean
          p_player_match_id: string
          p_score: number
        }
        Returns: {
          hole_number: number
          id: string
          score: number
          updated_at: string
        }[]
      }
      update_player_statistics_from_match_edit: {
        Args: { p_player_id: string }
        Returns: undefined
      }
      update_player_tee_preference: {
        Args: {
          p_admin_override?: boolean
          p_player_id: string
          p_preferred_position_group?: number
          p_preferred_tee_id: string
          p_season_id: string
          p_use_age_adjusted_tee: boolean
        }
        Returns: boolean
      }
      update_scorecard_image_url: {
        Args: { p_image_url: string; p_player_match_id: string }
        Returns: undefined
      }
      update_season:
        | {
            Args: {
              p_end_date?: string
              p_id: string
              p_is_active?: boolean
              p_name?: string
              p_season_type?: string
              p_start_date?: string
            }
            Returns: {
              created_at: string | null
              created_by: string | null
              creator: string | null
              end_date: string
              finalized_at: string | null
              handicap_count_solo_rounds: boolean
              handicap_match_weight: number
              handicap_tournament_best_n: number | null
              handicap_tournament_last_m: number | null
              handicap_tournament_weight: number
              id: string
              index_performance_constant: number
              is_active: boolean | null
              kp_game_fee: number
              name: string
              playoff_start_week: number | null
              pot_game_fee: number
              pot_game_gross_exclude: number
              scoring_version: string
              season_type: string
              split_week_number: number | null
              start_date: string
              updated_at: string | null
            }
            SetofOptions: {
              from: "*"
              to: "seasons"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: {
              p_end_date?: string
              p_id: string
              p_is_active?: boolean
              p_name?: string
              p_season_type?: string
              p_split_week_number?: number
              p_start_date?: string
            }
            Returns: Json
          }
      update_season_pot_fees: {
        Args: {
          p_kp_game_fee: number
          p_pot_game_fee: number
          p_pot_game_gross_exclude: number
          p_season_id: string
        }
        Returns: Json
      }
      update_season_signup_payment: {
        Args: {
          p_amount_paid: number
          p_paid_in_full: boolean
          p_signup_id: string
        }
        Returns: {
          amount_paid: number
          created_at: string
          id: string
          paid_in_full: boolean
          player_id: string
          season_id: string
          signed_up_at: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "season_signups"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_session_match_metadata_player_ids: {
        Args: { p_source_id: string; p_target_id: string }
        Returns: number
      }
      update_team_name_by_captain: {
        Args: { p_new_name: string; p_player_id: string; p_team_id: string }
        Returns: Json
      }
      update_team_scores_for_date: {
        Args: { p_match_date: string }
        Returns: undefined
      }
      update_tournament_player_details:
        | {
            Args: {
              p_index_override?: number
              p_is_active?: boolean
              p_position?: number
              p_team_id?: string
              p_tournament_id: string
              p_tournament_player_id: string
            }
            Returns: {
              best_ball_team_id: number | null
              created_at: string | null
              ghost_for_team_id: string | null
              id: string
              index_override: number | null
              is_active: boolean
              player_id: string
              position: number | null
              team_id: string | null
              tee_id: string | null
              total_score: number | null
              tournament_id: string
              updated_at: string | null
            }
            SetofOptions: {
              from: "*"
              to: "tournament_players"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: {
              p_index_override?: number
              p_is_active?: boolean
              p_position?: number
              p_team_id?: string
              p_tee_id?: string
              p_tournament_id: string
              p_tournament_player_id: string
            }
            Returns: {
              best_ball_team_id: number | null
              created_at: string | null
              ghost_for_team_id: string | null
              id: string
              index_override: number | null
              is_active: boolean
              player_id: string
              position: number | null
              team_id: string | null
              tee_id: string | null
              total_score: number | null
              tournament_id: string
              updated_at: string | null
            }
            SetofOptions: {
              from: "*"
              to: "tournament_players"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: {
              p_ghost_for_team_id?: string
              p_index_override?: number
              p_is_active?: boolean
              p_position?: number
              p_team_id?: string
              p_tee_id?: string
              p_tournament_id: string
              p_tournament_player_id: string
            }
            Returns: Json
          }
      update_tournament_session_match: {
        Args: {
          p_away_team_id?: string
          p_course_id?: string
          p_home_team_id?: string
          p_id: string
          p_match_format?: string
          p_metadata?: Json
          p_points_per_match?: number
          p_sequence_number?: number
          p_tee_time?: string
        }
        Returns: {
          away_team_id: string
          course_id: string | null
          created_at: string
          home_team_id: string
          id: string
          match_format: string
          metadata: Json
          points_per_match: number
          sequence_number: number
          tee_time: string | null
          tournament_day_id: string
          tournament_id: string
          tournament_session_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "tournament_session_matches"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_tournament_team:
        | {
            Args: { p_name?: string; p_position?: number; p_team_id: string }
            Returns: {
              captain_id: string | null
              color: string | null
              created_at: string | null
              current_points: number | null
              id: string
              is_defending_champion: boolean | null
              name: string
              photo_url: string | null
              points_to_win: number | null
              position: number | null
              total_score: number | null
              tournament_id: string
              updated_at: string | null
            }
            SetofOptions: {
              from: "*"
              to: "tournament_teams"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: {
              p_is_defending_champion?: boolean
              p_name?: string
              p_points_to_win?: number
              p_position?: number
              p_team_id: string
            }
            Returns: {
              captain_id: string | null
              color: string | null
              created_at: string | null
              current_points: number | null
              id: string
              is_defending_champion: boolean | null
              name: string
              photo_url: string | null
              points_to_win: number | null
              position: number | null
              total_score: number | null
              tournament_id: string
              updated_at: string | null
            }
            SetofOptions: {
              from: "*"
              to: "tournament_teams"
              isOneToOne: true
              isSetofReturn: false
            }
          }
      update_tournament_team_color: {
        Args: { p_color: string; p_team_id: string }
        Returns: Json
      }
      upsert_b3o4_hole_score: {
        Args: {
          p_gross: number
          p_group_id: string
          p_hole: number
          p_player_id: string
        }
        Returns: Json
      }
      upsert_course_hole_data: {
        Args: {
          p_course_id: string
          p_hole_number?: number
          p_par?: number
          p_stroke_index?: number
          p_tee_id: string
          p_yardage?: number
        }
        Returns: Json
      }
      upsert_course_tee: {
        Args: {
          p_color?: string
          p_course_id: string
          p_rating?: number
          p_slope?: number
          p_tee_name: string
        }
        Returns: Json
      }
      upsert_document_metadata: {
        Args: {
          p_doc_type: string
          p_storage_path: string
          p_title: string
          p_version: string
        }
        Returns: undefined
      }
      upsert_player_match: {
        Args: {
          p_id: string
          p_match_id: string
          p_nine_played: string
          p_opponent_handicap: number
          p_opponent_id: string
          p_opponent_tee_id: string
          p_player_handicap: number
          p_player_id: string
          p_player_tee_id: string
          p_position: number
          p_status?: string
          p_tee_time: string
        }
        Returns: Json
      }
      upsert_team_score: {
        Args: {
          p_dnf?: boolean
          p_gross_score: number
          p_hole_scores: Json
          p_net_score: number
          p_player_id: string
          p_round_id: string
          p_score_id?: string
          p_team_id: string
          p_tournament_id: string
        }
        Returns: Json
      }
      upsert_tournament_day_with_sessions:
        | {
            Args: {
              p_course_id?: string
              p_date: string
              p_day_number: number
              p_sessions?: Json
              p_tournament_id: string
            }
            Returns: {
              course_id: string | null
              created_at: string
              date: string | null
              day_number: number
              id: string
              sessions_count: number
              tournament_id: string
              updated_at: string
            }
            SetofOptions: {
              from: "*"
              to: "tournament_days"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: {
              p_date: string
              p_day_number: number
              p_sessions?: Json
              p_tournament_id: string
            }
            Returns: {
              course_id: string | null
              created_at: string
              date: string | null
              day_number: number
              id: string
              sessions_count: number
              tournament_id: string
              updated_at: string
            }
            SetofOptions: {
              from: "*"
              to: "tournament_days"
              isOneToOne: true
              isSetofReturn: false
            }
          }
      upsert_tournament_individual_config: {
        Args: {
          p_cut_line?: number
          p_handicap_adjustment_rule?: string
          p_hole_count?: string
          p_max_handicap?: number
          p_nine_hole_selection?: string
          p_notes?: string
          p_scramble_percentages?: Json
          p_tee_time_interval_minutes?: number
          p_tournament_id: string
        }
        Returns: {
          created_at: string
          cut_line: number | null
          handicap_adjustment_rule: string | null
          hole_count: string | null
          max_handicap: number | null
          nine_hole_selection: string | null
          notes: string | null
          scramble_percentages: Json | null
          tee_time_interval_minutes: number | null
          tournament_id: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "tournament_individual_configs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      upsert_tournament_player_points: {
        Args: {
          p_metadata?: Json
          p_player_id: string
          p_points: number
          p_points_source?: string
          p_session_match_id?: string
          p_team_id?: string
          p_tournament_id: string
          p_tournament_session_id?: string
        }
        Returns: {
          created_at: string
          id: string
          metadata: Json
          player_id: string
          points: number
          points_source: string
          session_match_id: string | null
          team_id: string | null
          tournament_id: string
          tournament_session_id: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "tournament_player_points"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      upsert_tournament_team_config: {
        Args: {
          p_allow_substitutions?: boolean
          p_default_points_to_win?: number
          p_defending_champion_advantage?: number
          p_last_champion?: string
          p_notes?: string
          p_points_rule?: Json
          p_roster_type?: string
          p_team_size: number
          p_total_points_available?: number
          p_total_teams?: number
          p_tournament_id: string
        }
        Returns: {
          allow_substitutions: boolean
          created_at: string
          default_points_to_win: number | null
          defending_champion_advantage: number | null
          last_champion: string | null
          notes: string | null
          points_rule: Json
          roster_type: string
          team_size: number
          total_points_available: number | null
          total_teams: number
          tournament_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "tournament_team_configs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      validate_skipped_years: { Args: { p_years: number[] }; Returns: boolean }
      withdraw_from_tournament: {
        Args: { p_tournament_id: string }
        Returns: Json
      }
    }
    Enums: {
      nine_played: "front" | "back"
      notification_type:
        | "match_reminder"
        | "signup_reminder"
        | "payment_reminder"
        | "tee_time_change"
        | "admin_message"
        | "player_message"
        | "score_posted"
        | "schedule_change"
        | "tournament_update"
        | "system"
      tournament_format_category: "individual" | "team"
      tournament_format_subtype:
        | "stroke_play"
        | "match_play"
        | "scramble"
        | "best_ball"
        | "stableford"
        | "skins"
        | "team_cup_play"
        | "best_3_of_4"
        | "horse_race"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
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
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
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
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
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
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      nine_played: ["front", "back"],
      notification_type: [
        "match_reminder",
        "signup_reminder",
        "payment_reminder",
        "tee_time_change",
        "admin_message",
        "player_message",
        "score_posted",
        "schedule_change",
        "tournament_update",
        "system",
      ],
      tournament_format_category: ["individual", "team"],
      tournament_format_subtype: [
        "stroke_play",
        "match_play",
        "scramble",
        "best_ball",
        "stableford",
        "skins",
        "team_cup_play",
        "best_3_of_4",
        "horse_race",
      ],
    },
  },
} as const

