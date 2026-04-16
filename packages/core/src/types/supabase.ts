export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "12.2.3 (519615d)"
  }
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
      flyers: {
        Row: {
          id: string
          title: string
          description: string | null
          file_name: string
          file_path: string
          file_type: string
          file_size: number | null
          is_active: boolean
          display_order: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          title: string
          description?: string | null
          file_name: string
          file_path: string
          file_type: string
          file_size?: number | null
          is_active?: boolean
          display_order?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          title?: string
          description?: string | null
          file_name?: string
          file_path?: string
          file_type?: string
          file_size?: number | null
          is_active?: boolean
          display_order?: number
          created_at?: string
          updated_at?: string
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
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "draft_picks_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_leaderboard_view"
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
      drafts: {
        Row: {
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
      handicap_index_history: {
        Row: {
          calculation_method: string
          created_at: string | null
          effective_date: string
          handicap_index: number
          id: string
          notes: string | null
          player_id: string
          rounds_used: number
        }
        Insert: {
          calculation_method: string
          created_at?: string | null
          effective_date: string
          handicap_index: number
          id?: string
          notes?: string | null
          player_id: string
          rounds_used?: number
        }
        Update: {
          calculation_method?: string
          created_at?: string | null
          effective_date?: string
          handicap_index?: number
          id?: string
          notes?: string | null
          player_id?: string
          rounds_used?: number
        }
        Relationships: [
          {
            foreignKeyName: "handicap_index_history_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "linked_players"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "handicap_index_history_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "handicap_index_history_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "handicap_index_history_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "unlinked_players"
            referencedColumns: ["id"]
          },
        ]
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
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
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
          is_playoff: boolean
          notes: string | null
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
          is_playoff?: boolean
          notes?: string | null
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
          is_playoff?: boolean
          notes?: string | null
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
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "team_leaderboard_view"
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
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "team_leaderboard_view"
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
      player_matches: {
        Row: {
          adjusted_gross_score: number | null
          created_at: string | null
          gross_score: number | null
          id: string
          match_id: string
          net_score: number | null
          nine_played: string
          opponent_adjusted_gross_score: number | null
          opponent_gross_score: number | null
          opponent_handicap: number | null
          opponent_id: string
          opponent_net_score: number | null
          opponent_points: number | null
          opponent_tee_id: string | null
          player_handicap: number | null
          player_id: string
          player_tee_id: string | null
          points: number
          position: number | null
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
          opponent_adjusted_gross_score?: number | null
          opponent_gross_score?: number | null
          opponent_handicap?: number | null
          opponent_id: string
          opponent_net_score?: number | null
          opponent_points?: number | null
          opponent_tee_id?: string | null
          player_handicap?: number | null
          player_id: string
          player_tee_id?: string | null
          points?: number
          position?: number | null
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
          opponent_adjusted_gross_score?: number | null
          opponent_gross_score?: number | null
          opponent_handicap?: number | null
          opponent_id?: string
          opponent_net_score?: number | null
          opponent_points?: number | null
          opponent_tee_id?: string | null
          player_handicap?: number | null
          player_id?: string
          player_tee_id?: string | null
          points?: number
          position?: number | null
          status?: string | null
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
      player_season_recap: {
        Row: {
          avg_gross: number | null
          avg_net: number | null
          best_differentials: Json | null
          created_at: string
          ending_index: number | null
          final_rank_by_position: number | null
          final_rank_overall: number | null
          first_half_matches_played: number | null
          first_half_points: number | null
          high_points_in_match: number | null
          id: string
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
          second_half_matches_played: number | null
          second_half_points: number | null
          starting_index: number | null
          team_id: string | null
          team_name: string | null
          ties: number
          total_points: number
          updated_at: string
          wins: number
        }
        Insert: {
          avg_gross?: number | null
          avg_net?: number | null
          best_differentials?: Json | null
          created_at?: string
          ending_index?: number | null
          final_rank_by_position?: number | null
          final_rank_overall?: number | null
          first_half_matches_played?: number | null
          first_half_points?: number | null
          high_points_in_match?: number | null
          id?: string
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
          second_half_matches_played?: number | null
          second_half_points?: number | null
          starting_index?: number | null
          team_id?: string | null
          team_name?: string | null
          ties?: number
          total_points?: number
          updated_at?: string
          wins?: number
        }
        Update: {
          avg_gross?: number | null
          avg_net?: number | null
          best_differentials?: Json | null
          created_at?: string
          ending_index?: number | null
          final_rank_by_position?: number | null
          final_rank_overall?: number | null
          first_half_matches_played?: number | null
          first_half_points?: number | null
          high_points_in_match?: number | null
          id?: string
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
          second_half_matches_played?: number | null
          second_half_points?: number | null
          starting_index?: number | null
          team_id?: string | null
          team_name?: string | null
          ties?: number
          total_points?: number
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
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "player_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_leaderboard_view"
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
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "player_season_statistics_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_leaderboard_view"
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
          preferred_tee_name: string
          season_id: string
          updated_at: string | null
          use_age_adjusted_tee: boolean | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_locked?: boolean | null
          player_id: string
          preferred_tee_name: string
          season_id: string
          updated_at?: string | null
          use_age_adjusted_tee?: boolean | null
        }
        Update: {
          created_at?: string | null
          id?: string
          is_locked?: boolean | null
          player_id?: string
          preferred_tee_name?: string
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
          email: string
          id: string
          index: number
          is_active: boolean
          name: string
          phone: string | null
          updated_at: string | null
          year_joined: number | null
          discord_handle: string | null
        }
        Insert: {
          created_at?: string | null
          date_of_birth?: string | null
          email: string
          id?: string
          index: number
          is_active?: boolean
          name: string
          phone?: string | null
          updated_at?: string | null
          year_joined?: number | null
          discord_handle?: string | null
        }
        Update: {
          created_at?: string | null
          date_of_birth?: string | null
          email?: string
          id?: string
          index?: number
          is_active?: boolean
          name?: string
          phone?: string | null
          updated_at?: string | null
          year_joined?: number | null
          discord_handle?: string | null
        }
        Relationships: []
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
            referencedRelation: "matches"
            referencedColumns: ["id"]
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
      seasons: {
        Row: {
          created_at: string | null
          created_by: string | null
          creator: string | null
          end_date: string
          handicap_match_weight: number
          handicap_tournament_best_n: number | null
          handicap_tournament_last_m: number | null
          handicap_tournament_weight: number
          id: string
          is_active: boolean | null
          name: string
          season_type: string
          start_date: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          creator?: string | null
          end_date: string
          handicap_match_weight?: number
          handicap_tournament_best_n?: number | null
          handicap_tournament_last_m?: number | null
          handicap_tournament_weight?: number
          id?: string
          is_active?: boolean | null
          name: string
          season_type?: string
          start_date: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          creator?: string | null
          end_date?: string
          handicap_match_weight?: number
          handicap_tournament_best_n?: number | null
          handicap_tournament_last_m?: number | null
          handicap_tournament_weight?: number
          id?: string
          is_active?: boolean | null
          name?: string
          season_type?: string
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
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_leaderboard_view"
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
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_season_recap_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_leaderboard_view"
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
          notes: string | null
          tee_time_interval_minutes: number | null
          tournament_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          cut_line?: number | null
          handicap_adjustment_rule?: string | null
          notes?: string | null
          tee_time_interval_minutes?: number | null
          tournament_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          cut_line?: number | null
          handicap_adjustment_rule?: string | null
          notes?: string | null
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
          created_at: string | null
          id: string
          index_override: number | null
          is_active: boolean
          player_id: string
          position: number | null
          team_id: string | null
          total_score: number | null
          tournament_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          index_override?: number | null
          is_active?: boolean
          player_id: string
          position?: number | null
          team_id?: string | null
          total_score?: number | null
          tournament_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          index_override?: number | null
          is_active?: boolean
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
          course_id: string | null
          created_at: string | null
          description: string | null
          end_date: string
          entry_fee: number | null
          format_category: Database["public"]["Enums"]["tournament_format_category"]
          format_subtype: Database["public"]["Enums"]["tournament_format_subtype"]
          id: string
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
        }
        Insert: {
          course_id?: string | null
          created_at?: string | null
          description?: string | null
          end_date: string
          entry_fee?: number | null
          format_category?: Database["public"]["Enums"]["tournament_format_category"]
          format_subtype?: Database["public"]["Enums"]["tournament_format_subtype"]
          id?: string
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
        }
        Update: {
          course_id?: string | null
          created_at?: string | null
          description?: string | null
          end_date?: string
          entry_fee?: number | null
          format_category?: Database["public"]["Enums"]["tournament_format_category"]
          format_subtype?: Database["public"]["Enums"]["tournament_format_subtype"]
          id?: string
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
          message: string
          metadata: Json | null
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
          message: string
          metadata?: Json | null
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
          message?: string
          metadata?: Json | null
          source?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Views: {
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
          opponent_actual_team_id: string | null
          opponent_actual_team_name: string | null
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
          player_handicap: number | null
          player_handicap_index: number | null
          player_id: string | null
          player_name: string | null
          player_tee_id: string | null
          player_tee_name: string | null
          points: number | null
          position: number | null
          season_id: string | null
          status: string | null
          team_id: string | null
          team_name: string | null
          tee_id: string | null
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
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["opponent_actual_team_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["opponent_team_id"]
            isOneToOne: false
            referencedRelation: "simplified_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["opponent_actual_team_id"]
            isOneToOne: false
            referencedRelation: "team_leaderboard_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["opponent_team_id"]
            isOneToOne: false
            referencedRelation: "team_leaderboard_view"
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
            columns: ["opponent_actual_team_id"]
            isOneToOne: false
            referencedRelation: "team_standings"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["opponent_team_id"]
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
            columns: ["opponent_actual_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["opponent_team_id"]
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
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["opponent_actual_team_id"]
            isOneToOne: false
            referencedRelation: "teams_with_players_view"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["opponent_team_id"]
            isOneToOne: false
            referencedRelation: "teams_with_players_view"
            referencedColumns: ["team_id"]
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
      team_leaderboard_view: {
        Row: {
          matches_played: number | null
          matches_won: number | null
          rank: number | null
          season_id: string | null
          team_id: string | null
          team_name: string | null
          total_points: number | null
        }
        Relationships: [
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
          created_at: string | null
          id: string
          index_override: number | null
          is_active: boolean
          player_id: string
          position: number | null
          team_id: string | null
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
      admin_backfill_player_statistics: {
        Args: never
        Returns: {
          message: string
          processed_players: number
          success: boolean
          total_matches: number
        }[]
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
      admin_update_player: {
        Args: {
          p_date_of_birth?: string
          p_email?: string
          p_index?: number
          p_name?: string
          p_phone?: string
          p_player_id: string
          p_year_joined?: number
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
          year_joined: number
        }[]
      }
      apply_player_field_overrides: {
        Args: { p_overrides: Json; p_target_id: string }
        Returns: undefined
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
      check_auth_email_exists: { Args: { p_email: string }; Returns: boolean }
      check_email_auth_status: { Args: { p_email: string }; Returns: Json }
      check_player_email_exists: { Args: { p_email: string }; Returns: string }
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
      compute_player_index_from_gross: {
        Args: { p_player_id: string }
        Returns: number
      }
      compute_player_tournament_index: {
        Args: { p_player_id: string; p_season_id: string }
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
          away_team_id: string
          away_team_score: number | null
          course: string
          course_id: string
          created_at: string | null
          date: string
          home_team_id: string
          home_team_score: number | null
          id: string
          is_playoff: boolean
          notes: string | null
          season_id: string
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
        }
        Returns: Json
      }
      create_season: {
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
          id: string
          is_active: boolean | null
          name: string
          season_type: string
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
              course_id: string | null
              created_at: string | null
              description: string | null
              end_date: string
              entry_fee: number | null
              format_category: Database["public"]["Enums"]["tournament_format_category"]
              format_subtype: Database["public"]["Enums"]["tournament_format_subtype"]
              id: string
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
              course_id: string | null
              created_at: string | null
              description: string | null
              end_date: string
              entry_fee: number | null
              format_category: Database["public"]["Enums"]["tournament_format_category"]
              format_subtype: Database["public"]["Enums"]["tournament_format_subtype"]
              id: string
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
      delete_courses_cascade: {
        Args: { p_course_ids: string[] }
        Returns: Json
      }
      delete_manual_round: { Args: { p_round_id: string }; Returns: boolean }
      delete_season_and_dependents: {
        Args: { p_force?: boolean; p_season_id: string }
        Returns: Json
      }
      delete_tournament_cascade: {
        Args: { p_tournament_id: string }
        Returns: undefined
      }
      delete_tournament_team: {
        Args: { p_team_id: string }
        Returns: {
          id: string
        }[]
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
          email: string
          id: string
          index: number
          is_active: boolean
          name: string
          phone: string | null
          updated_at: string | null
          year_joined: number | null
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
          email: string
          id: string
          index: number
          is_active: boolean
          name: string
          phone: string | null
          updated_at: string | null
          year_joined: number | null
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
          year_joined: number
        }[]
      }
      get_auth_id_from_player: {
        Args: { p_player_id: string }
        Returns: string
      }
      get_available_draft_players: {
        Args: {
          p_draft_id: string
          p_round_number?: number
          p_team_id?: string
        }
        Returns: {
          player_id: string
          player_index: number
          player_name: string
          player_position: number
          position_bucket: number
        }[]
      }
      get_course_by_id: { Args: { course_id: string }; Returns: Json }
      get_course_holes:
        | {
            Args: { p_course_id: string; p_tee_id: string }
            Returns: {
              handicap: number
              hole_number: number
              par: number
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
      get_course_tees: {
        Args: { p_course_id: string }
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
          name: string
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
      get_draft_state: { Args: { p_draft_id: string }; Returns: Json }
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
          course_name: string
          differential: number
          gross_total: number
          match_id: string
          nine_played: string
          rating: number
          round_date: string
          slope: number
          tee_name: string
        }[]
      }
      get_player_age_eligible_tee: {
        Args: { p_player_id: string; p_season_start_date?: string }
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
          year_joined: number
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
          adjusted_gross_total: number | null
          course_name: string
          differential: number
          gross_total: number
          nine_played: string
          round_date: string
          tee_name: string
        }[]
      }
      get_player_id_from_auth: {
        Args: { p_auth_user_id: string }
        Returns: string
      }
      get_player_last_20_gross: {
        Args: { p_player_id: string }
        Returns: {
          adjusted_gross_total: number | null
          course_id: string
          course_name: string
          gross_total: number
          match_id: string
          nine_played: string
          round_date: string
          tee_id: string
          tee_name: string
        }[]
      }
      get_player_leaderboard: {
        Args: { season_id_param?: string }
        Returns: {
          average_gross_score: number
          average_net_score: number
          average_points: number
          low_gross_score: number
          low_net_score: number
          matches_played: number
          matches_won: number
          overall_rank: number
          player_id: string
          player_index: string
          player_name: string
          player_position: number
          rank: number
          team_id: string
          team_name: string
          team_position: number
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
        Returns: {
          course_id: string
          course_name: string
          created_at: string
          formatted_tee_time: string
          gross_score: number
          id: string
          match_date: string
          match_id: string
          net_score: number
          nine_played: string
          opponent_gross_score: number
          opponent_handicap: number
          opponent_id: string
          opponent_name: string
          opponent_net_score: number
          opponent_points: number
          opponent_tee_id: string
          opponent_tee_name: string
          player_handicap: number
          player_id: string
          player_name: string
          player_tee_id: string
          player_tee_name: string
          points: number
          position: number
          scorecard_image_url: string | null
          status: string
          team_id: string
          team_name: string
          tee_id: string
          tee_time: string
          updated_at: string
        }[]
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
          opponent_handicap: number | null
          opponent_id: string
          opponent_name: string
          opponent_tee_name: string | null
          player_handicap: number | null
          player_id: string
          player_name: string
          player_tee_name: string | null
          status: string
          tee_time: string
          week_number: number
        }[]
      }
      get_player_matches_for_match: {
        Args: { p_match_id: string }
        Returns: {
          created_at: string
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
          opponent_tee_id: string
          player_handicap: number
          player_id: string
          player_name: string
          player_tee_id: string
          points: number
          position: number
          status: string
          team_id: string
          team_name: string
          tee_time: string
          updated_at: string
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
          amount_paid: number
          created_at: string
          has_paid: boolean
          in_kp_game: boolean
          in_pot_game: boolean
          player_id: string
          season_id: string
          updated_at: string
        }[]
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
        Args: { p_player_id: string; p_season_id?: string }
        Returns: {
          current_age: number
          current_preference: string
          eligible_for_white: boolean
          eligible_for_yellow: boolean
          preference_locked: boolean
          uses_age_adjusted: boolean
          years_until_white_tee: number
          years_until_yellow_tee: number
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
      get_tournament_format_config: {
        Args: { p_tournament_id: string }
        Returns: {
          individual_config: Json
          team_config: Json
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
          player_name: string
          source: string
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
        Args: {
          p_draft_date?: string
          p_season_id: string
          p_team_count: number
        }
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
      is_auth_admin: { Args: { p_auth_user_id: string }; Returns: boolean }
      is_player_admin: { Args: { player_id_param: string }; Returns: boolean }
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
      make_draft_pick: {
        Args: {
          p_draft_id: string
          p_picked_by?: string
          p_player_id: string
          p_team_id: string
        }
        Returns: Json
      }
      mark_all_notifications_read: {
        Args: { p_player_id: string }
        Returns: number
      }
      mark_notification_read: {
        Args: { p_notification_id: string }
        Returns: undefined
      }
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
      populate_individual_matches_for_week: {
        Args: { p_pairings: Json; p_season_id: string; p_week_number: number }
        Returns: number
      }
      populate_player_matches_for_match: {
        Args: { p_match_id: string }
        Returns: Json
      }
      populate_player_matches_for_week:
        | { Args: { p_week_number: number }; Returns: undefined }
        | {
            Args: { p_season_id?: string; p_week_number: number }
            Returns: Json
          }
        | {
            Args: {
              p_nine_to_play?: string
              p_season_id?: string
              p_week_number: number
            }
            Returns: Json
          }
      preview_delete_season: { Args: { p_season_id: string }; Returns: Json }
      preview_test_season_reset: {
        Args: { p_season_id: string }
        Returns: Json
      }
      recalculate_match_points: {
        Args: { p_match_id: string }
        Returns: undefined
      }
      recalculate_season_rankings: {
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
      remove_players_from_tournament: {
        Args: { p_tournament_id: string; p_tournament_player_ids: string[] }
        Returns: {
          deleted_count: number
        }[]
      }
      remove_tournament_players_from_team: {
        Args: { p_tournament_id: string; p_tournament_player_ids: string[] }
        Returns: {
          updated_count: number
        }[]
      }
      reorder_all_draft_teams_by_index: {
        Args: { p_draft_id: string }
        Returns: undefined
      }
      reorder_team_positions_by_index: {
        Args: { p_season_id?: string; p_team_id: string }
        Returns: Json
      }
      reset_test_season: { Args: { p_season_id: string }; Returns: Json }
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
        Returns: {
          created_at: string | null
          id: string
          name: string
          season_id: string
          updated_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "teams"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      schedule_draft: {
        Args: {
          p_draft_date: string
          p_season_id: string
          p_team_count: number
        }
        Returns: Json
      }
      send_draft_start_reminders: { Args: never; Returns: undefined }
      set_active_players: { Args: { p_player_ids: string[] }; Returns: Json }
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
              amount_paid: number
              created_at: string
              has_paid: boolean
              in_kp_game: boolean
              in_pot_game: boolean
              player_id: string
              season_id: string
              updated_at: string
            }[]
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
      start_week: {
        Args: { p_season_id?: string; p_week_number: number }
        Returns: Json
      }
      submit_feedback:
        | {
            Args: {
              p_category: string
              p_email: string
              p_ip_hash?: string
              p_message: string
              p_metadata?: Json
              p_user_agent?: string
            }
            Returns: {
              category: string | null
              created_at: string
              email: string | null
              id: string
              ip_hash: string | null
              message: string
              metadata: Json | null
              source: string
              user_agent: string | null
              user_id: string | null
            }
            SetofOptions: {
              from: "*"
              to: "website_feedback"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: {
              p_category: string
              p_email: string
              p_ip_hash?: string
              p_message: string
              p_metadata?: Json
              p_source?: string
              p_user_agent?: string
            }
            Returns: {
              category: string | null
              created_at: string
              email: string | null
              id: string
              ip_hash: string | null
              message: string
              metadata: Json | null
              source: string
              user_agent: string | null
              user_id: string | null
            }
            SetofOptions: {
              from: "*"
              to: "website_feedback"
              isOneToOne: true
              isSetofReturn: false
            }
          }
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
      update_adjusted_gross_score: {
        Args: { p_player_match_id: string }
        Returns: undefined
      }
      update_adjusted_gross_scores: {
        Args: { p_player_match_id: string }
        Returns: undefined
      }
      update_all_player_indexes: {
        Args: Record<PropertyKey, never>
        Returns: {
          new_index: number
          player_id: string
          player_name: string
          updated: boolean
        }[]
      }
      update_player_index_combined: {
        Args: { p_player_id: string }
        Returns: number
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
        Returns: {
          away_team_id: string
          away_team_score: number
          course_id: string
          created_at: string
          date: string
          home_team_id: string
          home_team_score: number
          id: string
          season_id: string
          status: string
          updated_at: string
          week_number: number
        }[]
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
      update_player_active_status: {
        Args: { p_is_active: boolean; p_player_id: string }
        Returns: Json
      }
      update_player_index_from_gross: {
        Args: { p_player_id: string }
        Returns: number
      }
      get_player_tournament_differentials: {
        Args: { p_player_id: string; p_season_id: string }
        Returns: {
          differential_18h: number
          differential_9h_eq: number
          gross_total: number
          rating: number
          round_date: string
          slope: number
          tournament_name: string
          tournament_score_id: string
        }[]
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
          p_preferred_tee_name: string
          p_season_id: string
          p_use_age_adjusted_tee: boolean
        }
        Returns: boolean
      }
      update_season: {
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
          id: string
          is_active: boolean | null
          name: string
          season_type: string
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
      update_team_scores_for_date: {
        Args: { p_match_date: string }
        Returns: undefined
      }
      update_tournament_player_details: {
        Args: {
          p_index_override?: number
          p_is_active?: boolean
          p_position?: number
          p_team_id?: string
          p_tournament_id: string
          p_tournament_player_id: string
        }
        Returns: {
          created_at: string | null
          id: string
          index_override: number | null
          is_active: boolean
          player_id: string
          position: number | null
          team_id: string | null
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
          p_notes?: string
          p_tee_time_interval_minutes?: number
          p_tournament_id: string
        }
        Returns: {
          created_at: string
          cut_line: number | null
          handicap_adjustment_rule: string | null
          notes: string | null
          tee_time_interval_minutes: number | null
          tournament_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "tournament_individual_configs"
          isOneToOne: true
          isSetofReturn: false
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
      ],
    },
  },
} as const
