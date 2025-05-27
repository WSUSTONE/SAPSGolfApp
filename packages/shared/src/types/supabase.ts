/**
 * This file contains TypeScript types for the Supabase database.
 * These types are generated from the database schema and used for type safety.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      players: {
        Row: {
          id: string
          name: string
          email: string
          handicap: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          email: string
          handicap?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          email?: string
          handicap?: number
          created_at?: string
          updated_at?: string
        }
      }
      matches: {
        Row: {
          id: string
          date: string
          course_name: string
          tee_time?: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          date: string
          course_name: string
          tee_time?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          date?: string
          course_name?: string
          tee_time?: string
          created_at?: string
          updated_at?: string
        }
      }
      player_rounds: {
        Row: {
          id: string
          player_id: string
          date: string
          course_name: string
          score: number
          differential: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          player_id: string
          date: string
          course_name: string
          score: number
          differential: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          player_id?: string
          date?: string
          course_name?: string
          score?: number
          differential?: number
          created_at?: string
          updated_at?: string
        }
      }
      seasons: {
        Row: {
          id: string
          name: string
          is_current: boolean
          start_date: string
          end_date: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          is_current?: boolean
          start_date: string
          end_date: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          is_current?: boolean
          start_date?: string
          end_date?: string
          created_at?: string
          updated_at?: string
        }
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_player_season_stats: {
        Args: {
          p_player_id: string
          p_season_id: string
        }
        Returns: {
          matches_played: number
          matches_won: number
          win_percentage: number
          average_score: number
        }
      }
      get_upcoming_matches: {
        Args: {
          p_player_id: string
          p_limit: number
        }
        Returns: Array<{
          id: string
          name: string
          date: string
          course_name: string
          tee_time?: string
        }>
      }
    }
    Enums: {
      [_ in never]: never
    }
  }
}
