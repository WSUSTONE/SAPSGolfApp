import { Player } from './player';
import { MatchStatus } from './match';

/**
 * Represents a team in the SAPS Golf system
 */
export interface Team {
  /** Unique identifier for the team */
  id: string;
  
  /** Name of the team */
  name: string;
  
  /** ID of the season this team belongs to */
  season_id: string;
  
  /** Total points accumulated by the team in the current season */
  total_points?: number;
  
  /** Current rank of the team in the standings */
  rank?: number;
  
  /** URL or path to the team's logo/image */
  logo_url?: string;
  
  /** Optional team description */
  description?: string;
  
  /** Timestamp when the record was created */
  created_at?: string;
  
  /** Timestamp when the record was last updated */
  updated_at?: string;
}

/**
 * Represents a player's membership in a team
 */
export interface TeamMember {
  /** Unique identifier for the team membership */
  id: string;
  
  /** ID of the team */
  team_id: string;
  
  /** ID of the player */
  player_id: string;
  
  /** Player's position within the team (1-6) */
  position: number;
  
  /** Whether this player is currently active on the team */
  is_active: boolean;
  
  /** Date when the player joined the team */
  joined_date: string;
  
  /** Optional date when the player left the team */
  left_date?: string;
  
  /** Timestamp when the record was created */
  created_at: string;
  
  /** Timestamp when the record was last updated */
  updated_at: string;
  
  /** Player details (joined from players table) */
  player?: Player;
}

/**
 * Represents a match between two teams
 */
import { Course } from './course';

export interface TeamMatch {
  /** Unique identifier for the team match */
  id: string;
  
  /** ID of the season this match belongs to */
  season_id: string;
  
  /** ID of the home team */
  home_team_id: string;
  
  /** ID of the away team */
  away_team_id: string;
  
  /** Date of the match */
  match_date: string;
  
  /** Tee time for the match */
  tee_time: string;
  
  /** Course where the match is being played */
  course: string; // Name of the course
  course_id: string; // ID of the course
  
  /** Total points earned by the home team */
  home_team_score?: number | null;
  
  /** Total points earned by the away team */
  away_team_score?: number | null;
  
  /** Status of the match */
  status: MatchStatus;
  week_number: number;
  
  /** Optional notes about the match */
  notes?: string;
  
  /** Timestamp when the record was created */
  created_at?: string;
  
  /** Timestamp when the record was last updated */
  updated_at?: string;
  
  /** Home team details (joined from teams table) */
  home_team?: Team;
  
  /** Away team details (joined from teams table) */
  away_team?: Team;
  course_details?: Course; // Optional: for full course object if joined
}

/**
 * Represents a season in the SAPS Golf league
 */
export interface Season {
  /** Unique identifier for the season */
  id: string;
  
  /** Name of the season (e.g., '2023 Summer Season') */
  name: string;
  
  /** Start date of the season (YYYY-MM-DD) */
  start_date: string;
  
  /** End date of the season (YYYY-MM-DD) */
  end_date: string;
  
  /** Whether this is the currently active season */
  is_active: boolean;
  
  /** Optional description of the season */
  description?: string;
  
  /** Timestamp when the record was created */
  created_at: string;
}

/**
 * Extended team information with player members
 */
export interface TeamWithPlayers extends Team {
  team_players?: Array<{
    id: string;
    player_id: string;
    position: number;
    players: Pick<Player, 'id' | 'name' | 'index'>;
  }>;
  members: Array<TeamMember & { player: Player }>;
  player: Player;
  season?: Season;
  upcoming_matches?: TeamMatch[];
  match_history?: TeamMatch[];
}
