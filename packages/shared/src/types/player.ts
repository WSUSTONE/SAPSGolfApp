/**
 * Represents a player in the SAPS Golf system
 */
export interface Player {
  /** Unique identifier for the player */
  id: string;
  
  /** Player's full name */
  name: string;
  
  /** Player's email address */
  email: string;
  
  /** Player's phone number */
  phone: string | null;
  
  /** Current handicap index */
  index: number;
  
  /** Date of birth in YYYY-MM-DD format */
  date_of_birth: string | null;
  
  /** Number of years active in SAPS */
  years_active: number | null;
  
  /** Whether the player is currently active */
  is_active?: boolean;
  is_admin?: boolean;

  /** The ID of the team the player belongs to */
  team_id?: string | null;
  
  /** Timestamp when the record was created */
  created_at: string | null;
  
  /** Timestamp when the record was last updated */
  updated_at: string | null;
}

