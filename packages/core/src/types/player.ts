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

  /** Tee time scheduling preference */
  tee_time_preference?: string | null;

  /** Free-text note when tee_time_preference is 'other' */
  tee_time_preference_note?: string | null;

  /** Whether the player is an admin - backward compatibility field */
  is_admin?: boolean;
}

