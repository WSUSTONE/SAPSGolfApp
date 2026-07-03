/**
 * Represents a player in the SAPS Golf system
 * Maps to the 'players' table in the database
 */
export interface Player {
  /** Unique identifier for the player */
  id: string;
  
  /** Player's full name (legacy single field — kept for display fallback) */
  name: string;

  /** Player's first name */
  first_name?: string | null;

  /** Player's last name */
  last_name?: string | null;
  
  /** Player's email address (used for auth) */
  email: string;
  
  /** Contact phone number */
  phone: string | null;
  
  /** Player's handicap index */
  index: number;
  
  /** Date of birth */
  date_of_birth: string | null;
  
  /** Calendar year the player joined the league */
  year_joined: number | null;

  /** Years where the player was not participating (excluded from tenure calculations) */
  skipped_years?: number[];
  
  /** Timestamp when the record was created */
  created_at: string | null;
  
  /** Timestamp when the record was last updated */
  updated_at: string | null;

  /** Whether the player is active (eligible for draft and season participation) */
  is_active: boolean;

  /** Player's Discord handle/username */
  discord_handle?: string | null;

  /** URL to the player's profile photo stored in Supabase Storage */
  profile_photo_url?: string | null;

  /** Tee time scheduling preference */
  tee_time_preference?: string | null;

  /** Free-text note when tee_time_preference is 'other' */
  tee_time_preference_note?: string | null;

  /** Whether the player is an admin - backward compatibility field */
  is_admin?: boolean;
}

/**
 * Represents a historical record of a player's handicap index
 * Maps to the 'player_index_history' table in the database
 */
export interface PlayerIndexHistory {
  /** Unique identifier for the history record */
  id: string;

  /** Foreign key to players.id */
  player_id: string;

  /** Foreign key to seasons.id */
  season_id: string;

  /** The handicap index value at this point in time */
  index_value: number;

  /** When this index value was recorded */
  recorded_at: string;

  /** Source of the index record: season_start, player_join, manual, etc. */
  source: string;
}

/**
 * Represents index change leaderboard entry from the index_change_leaderboard view
 */
export interface IndexChangeLeaderboardEntry {
  player_id: string;
  season_id: string;
  /** Earliest recorded week number in player_index_history for the season */
  starting_week: number;
  /** Latest recorded week number in player_index_history for the season */
  current_week: number;
  starting_index: number;
  current_index: number;
  /** (starting_index + C) / (current_index + C); >1 means index dropped (improved). */
  index_performance_ratio: number | null;
  player_name: string;
  season_name: string;
}

