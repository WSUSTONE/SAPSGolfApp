import { Player } from './player';
import { Team } from './team';

export type TournamentStatus = 'scheduled' | 'in_progress' | 'completed';

export type TournamentScoringType =
  | 'net'
  | 'gross'
  | 'best_ball_2'
  | 'best_ball_4'
  | 'scramble_2'
  | 'scramble_4'
  | 'scramble_6'
  | 'step_away_scramble'
  | 'stableford_2'
  | 'stableford_4'
  | 'best_3_of_4_net'
  | 'horse_race';

export type TournamentFormatCategory = 'individual' | 'team';

export type TournamentFormatSubtype =
  | 'stroke_play'
  | 'match_play'
  | 'scramble'
  | 'best_ball'
  | 'stableford'
  | 'skins'
  | 'team_cup_play'
  | 'best_3_of_4'
  | 'horse_race';

export interface TournamentTeamConfig {
  tournament_id: string;
  team_size: number;
  total_teams: number;
  roster_type: string;
  points_rule: Record<string, unknown> | null;
  allow_substitutions: boolean;
  notes?: string | null;
  /** Total points available across all matches in the tournament */
  total_points_available?: number | null;
  /** Default points needed to win (challenger target) */
  default_points_to_win?: number | null;
  /** Points advantage for defending champion (e.g., 0.5 means they need 0.5 fewer points) */
  defending_champion_advantage?: number | null;
  /** Name of last year's champion team (for reference) */
  last_champion?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TournamentIndividualConfig {
  tournament_id: string;
  tee_time_interval_minutes?: number | null;
  cut_line?: number | null;
  handicap_adjustment_rule?: string | null;
  notes?: string | null;
  hole_count?: '9' | '18' | null;
  nine_hole_selection?: 'front' | 'back' | null;
  /** Maximum course handicap allowed per player. Null = no cap. */
  max_handicap?: number | null;
  /**
   * Custom scramble handicap percentages, ordered lowest-index to highest-index
   * (e.g. [0.25, 0.20, 0.15, 0.10] for a 4-person scramble). Null/undefined
   * falls back to the USGA defaults from getScramblePercentages().
   */
  scramble_percentages?: number[] | null;
  created_at: string;
  updated_at: string;
}

export interface TournamentSession {
  id: string;
  tournament_day_id: string;
  session_number: number;
  name: string;
  match_format: string;
  course_id?: string | null;
  course_name?: string | null;
  is_team_format: boolean;
  max_matches?: number | null;
  points_per_match: number;
  created_at?: string;
  updated_at?: string;
}

export type TournamentSessionHandicapFormat = 'individual' | 'best_ball' | 'scramble' | 'shamble';

export interface TournamentSessionMatchPlayerMetadata {
  tournament_player_id?: string;
  player_id?: string;
  name?: string;
  /** Tee ID - slope/rating/par looked up from tees table at display time */
  tee_id?: string;
  // DEPRECATED: The following fields are no longer written to metadata.
  // Handicap data is now calculated at runtime from tournament_players.index_override
  // and tee slope/rating. These fields may still exist in legacy data.
  /** @deprecated - looked up from tees table by tee_id */
  tee_name?: string;
  /** @deprecated - calculated at runtime */
  handicap?: number | null;
  /** @deprecated - fetched from tournament_players.index_override */
  index?: number | null;
  /** @deprecated - calculated at runtime from index and match format */
  adjusted_index?: number | null;
  /** @deprecated - determined by match format */
  adjustment_percentage?: number | null;
}

export interface TournamentSessionHandicapSummary {
  format: TournamentSessionHandicapFormat;
  calculated_at?: string;
  home_team_handicap?: number | null;
  away_team_handicap?: number | null;
}

export interface TournamentSessionMatchMetadata {
  home_team_id?: string;
  away_team_id?: string;
  home_team_name?: string;
  away_team_name?: string;
  scoring?: TournamentSessionHandicapSummary;
  home_players?: TournamentSessionMatchPlayerMetadata[];
  away_players?: TournamentSessionMatchPlayerMetadata[];
}

export interface TournamentSessionMatch {
  id: string;
  tournament_id: string;
  tournament_day_id: string;
  tournament_session_id: string;
  sequence_number: number;
  home_team_id: string;
  away_team_id: string;
  match_format: string;
  course_id?: string | null;
  points_per_match: number;
  tee_time?: string | null;
  metadata?: TournamentSessionMatchMetadata | Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface TournamentPlayerPoint {
  id: string;
  tournament_id: string;
  team_id?: string | null;
  player_id: string;
  tournament_session_id?: string | null;
  session_match_id?: string | null;
  points_source: string;
  points: number;
  metadata?: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface TournamentCupPlayer {
  tournament_player_id: string;
  player_id: string;
  player_name?: string;
  position?: number;
  handicap?: number | null;
}

export interface TournamentTeamRoster {
  team_id: string;
  tournament_team_id?: string;
  name: string;
  players: TournamentCupPlayer[];
}

export interface TournamentDaySchedule {
  id: string;
  tournament_id: string;
  day_number: number;
  date: string | null;
  course_id?: string | null;
  course_name?: string | null;
  sessions_count: number;
  created_at?: string;
  updated_at?: string;
  sessions: TournamentSession[];
}



/**
 * Represents a tournament in the SAPS Golf system
 */
export interface Tournament {
  /** Unique identifier for the tournament */
  id: string;

  /** Flag to mark test tournaments (hidden from regular users) */
  is_test?: boolean;

  /** When true, teams are formed by a captain-driven bucketed draft. */
  uses_draft?: boolean;

  /** Flag for admins to hide a tournament from public listings */
  is_hidden?: boolean;
  
  /** Name of the tournament */
  name: string;
  
  /** Optional description of the tournament */
  description?: string;
  
  /** ID of the season this tournament belongs to */
  season_id: string;
  
  /** Start date of the tournament (YYYY-MM-DD) */
  start_date: string;
  
  /** End date of the tournament (YYYY-MM-DD) */
  end_date: string;
  
  /** Current status of the tournament */
  status: TournamentStatus;
  
  /** Type of scoring used in the tournament */
  scoring_type: TournamentScoringType;
  
  /** Number of players per team (if team event) */
  team_size?: number;
  
  /** ID of the course where the tournament is being played */
  course_id?: string;
  
  /** Whether the tournament is open for registration */
  is_registration_open?: boolean;
  
  /** Maximum number of participants (if applicable) */
  max_participants?: number;
  
  /** Entry fee for the tournament (in cents) */
  entry_fee?: number;
  
  /** Optional registration deadline */
  registration_deadline?: string;
  
  /** High-level format classification */
  format_category: TournamentFormatCategory;

  /** Specific format subtype */
  format_subtype: TournamentFormatSubtype;

  /** Optional team config when format_category = 'team' */
  team_config?: TournamentTeamConfig | null;

  /** Optional individual config when format_category = 'individual' */
  individual_config?: TournamentIndividualConfig | null;

  /** When true, scores from this tournament are excluded from handicap index calculations */
  exclude_from_index?: boolean;

  /** Optional day/session breakdown */
  schedule?: TournamentDaySchedule[];
  
  /** Timestamp when the record was created */
  created_at: string;
  
  /** Timestamp when the record was last updated */
  updated_at: string;
  
  // Joined fields from relations
  season?: {
    id: string;
    name: string;
  };
  
  course?: {
    id: string;
    name: string;
    city?: string;
    state?: string;
    country?: string;
  };
}

export interface CreateTournamentInput {
  name: string;
  season_id: string;
  start_date: string;
  end_date: string;
  scoring_type: TournamentScoringType;
  status?: TournamentStatus;
  description?: string;
  team_size?: number;
  course_id?: string;
  exclude_from_index?: boolean;
  is_registration_open?: boolean;
  max_participants?: number;
  entry_fee?: number;
  registration_deadline?: string;
  format_category?: TournamentFormatCategory;
  format_subtype?: TournamentFormatSubtype;
  team_config?: UpsertTournamentTeamConfigInput;
  individual_config?: UpsertTournamentIndividualConfigInput;
  schedule?: UpsertTournamentDayInput[];
}

export interface UpsertTournamentTeamConfigInput {
  team_size: number;
  total_teams?: number;
  roster_type?: string;
  points_rule?: Record<string, unknown> | null;
  allow_substitutions?: boolean;
  notes?: string | null;
  /** Total points available across all matches in the tournament */
  total_points_available?: number | null;
  /** Default points needed to win (challenger target) */
  default_points_to_win?: number | null;
  /** Points advantage for defending champion (e.g., 0.5 or 1) */
  defending_champion_advantage?: number | null;
  /** Name of last year's champion team (for reference) */
  last_champion?: string | null;
}

export interface UpsertTournamentIndividualConfigInput {
  tee_time_interval_minutes?: number | null;
  cut_line?: number | null;
  handicap_adjustment_rule?: string | null;
  notes?: string | null;
  hole_count?: '9' | '18' | null;
  nine_hole_selection?: 'front' | 'back' | null;
  /** Maximum course handicap cap per player for net scoring. Null = no cap. */
  max_handicap?: number | null;
  /** Custom scramble handicap percentages, ordered lowest-index to highest-index. */
  scramble_percentages?: number[] | null;
}

export interface UpsertTournamentSessionInput {
  session_number: number;
  name: string;
  match_format: string;
  course_id?: string | null;
  is_team_format?: boolean;
  max_matches?: number | null;
  points_per_match?: number;
}

export interface UpsertTournamentDayInput {
  day_number: number;
  date: string;
  course_id?: string | null;
  sessions?: UpsertTournamentSessionInput[];
}

export interface InsertTournamentSessionMatchInput {
  tournament_id: string;
  tournament_day_id: string;
  tournament_session_id: string;
  sequence_number: number;
  home_team_id: string;
  away_team_id: string;
  match_format: string;
  course_id?: string | null;
  points_per_match?: number;
  tee_time?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface UpdateTournamentSessionMatchInput extends Omit<InsertTournamentSessionMatchInput, 'tournament_id' | 'tournament_day_id' | 'tournament_session_id'> {
  id: string;
}

export interface UpsertTournamentPlayerPointInput {
  tournament_id: string;
  player_id: string;
  points: number;
  points_source?: string;
  team_id?: string | null;
  tournament_session_id?: string | null;
  session_match_id?: string | null;
  metadata?: Record<string, unknown> | null;
}

/**
 * Represents a team participating in a tournament
 */
export interface TournamentTeam {
  /** Unique identifier for the tournament team entry */
  id: string;
  
  /** ID of the tournament */
  tournament_id: string;
  
  /** Name of the team in this tournament */
  name: string;
  
  /** Total score for the team in the tournament */
  total_score?: number;
  
  /** Current position in the tournament standings */
  position?: number;
  
  /** Optional team logo URL */
  logo_url?: string;

  /** Team photo URL stored in the team-photos storage bucket */
  photo_url?: string | null;

  /** Optional team description */
  description?: string;
  
  /** Points needed for this team to win the tournament */
  points_to_win?: number | null;
  
  /** True if this team is the defending champion */
  is_defending_champion?: boolean;
  
  /** Running total of points earned in this tournament */
  current_points?: number;
  
  /** Hex color code for team display (e.g., #1976d2) */
  color?: string | null;
  
  /** Timestamp when the record was created */
  created_at: string;
  
  /** Timestamp when the record was last updated */
  updated_at: string;
  
  // Joined fields
  team?: Team;
  members?: TournamentPlayer[];
}

/**
 * Represents a player's participation in a tournament
 */
export interface TournamentPlayer {
  /** Unique identifier for the tournament player entry */
  id: string;
  
  /** ID of the tournament */
  tournament_id: string;
  
  /** ID of the player */
  player_id: string;
  
  /** ID of the team the player is on (if team event) */
  team_id?: string;
  
  /** Optional per-tournament handicap override (index) */
  index_override?: number;

  /** Tee the player plays from in this tournament */
  tee_id?: string | null;

  /** Secondary team this player ghosts for (scores count for both teams) */
  ghost_for_team_id?: string | null;

  /** Total score in the tournament */
  total_score?: number;
  
  /** Current position in the tournament */
  position?: number;
  
  /** Whether the player is active in the tournament */
  is_active: boolean;
  
  /** Timestamp when the record was created */
  created_at: string;
  
  /** Timestamp when the record was last updated */
  updated_at: string;
  
  // Joined fields
  player?: Player;
  team?: TournamentTeam;
}

/**
 * Represents a round in a tournament
 */
/**
 * Represents a round within a tournament
 */
export interface TournamentRound {
  /** Unique identifier for the tournament round */
  id: string;
  
  /** ID of the tournament this round belongs to */
  tournament_id: string;
  
  /** Round number (1, 2, 3, etc.) */
  round_number: number;
  
  /** Date of the round (YYYY-MM-DD) */
  date: string | null;
  
  /** Status of the round */
  status: TournamentStatus;
  
  /** Optional name for the round (e.g., 'Championship Round') */
  name?: string;
  
  /** Optional description of the round */
  description?: string;
  
  /** ID of the course for this round */
  course_id?: string;
  
  /** Tee time for the round */
  tee_time?: string;
  
  /** Whether this is a practice round */
  is_practice_round?: boolean;
  
  /** Number of holes for this round (9 or 18, default 18) */
  num_holes?: number;

  /**
   * Optional per-round scoring type override. When null/undefined the round
   * inherits the tournament's scoring_type. Lets one tournament mix formats
   * (e.g. team days + an individual round). Resolve via effectiveScoringType().
   */
  scoring_type?: TournamentScoringType | null;

  /**
   * Whether this round's scores count toward the overall tournament standings.
   * Defaults true; admins uncheck rounds that shouldn't count (e.g. practice).
   */
  counts_toward_overall?: boolean;

  /** Timestamp when the record was created */
  created_at: string;
  
  /** Timestamp when the record was last updated */
  updated_at: string;
  
  // Joined fields
  tournament?: Tournament;
  course?: {
    name: string;
    city?: string;
    state?: string;
    country?: string;
  };
}

/**
 * Represents a score for a single hole in a tournament round
 */
export interface TournamentScore {
  /** Unique identifier for the score */
  id: string;
  
  /** ID of the tournament */
  tournament_id: string;
  
  /** ID of the round */
  round_id: string;
  
  /** ID of the player */
  player_id: string;
  
  /** ID of the team (for team events) */
  team_id?: string;
  
  /** Hole number (1-18) */
  hole_number: number;
  
  /** Score for the hole */
  score: number;
  
  /** Whether this is a net score (true) or gross score (false) */
  is_net: boolean;
  
  /** Number of putts on this hole */
  putts?: number;
  
  /** Whether the player hit the fairway (for par 4/5 holes) */
  fairway_hit?: boolean;
  
  /** Number of penalties on this hole */
  penalties?: number;
  
  /** Notes about the score */
  notes?: string;
  
  /** Timestamp when the record was created */
  created_at: string;
  
  /** Timestamp when the record was last updated */
  updated_at: string;
  
  // Joined fields
  player?: Player;
  team?: TournamentTeam;
  round?: TournamentRound;
}

/**
 * Represents an entry in a tournament leaderboard
 */
export interface TournamentLeaderboard {
  /** Unique identifier for the leaderboard entry */
  id: string;
  
  /** ID of the tournament */
  tournament_id: string;
  
  /** Name of the player or team */
  name: string;
  
  /** Total score */
  total_score: number;
  
  /** Current position in the leaderboard */
  position: number;
  
  /** Number of rounds played */
  rounds_played: number;
  
  /** Average score per round */
  average_score: number;
  
  /** Best round score */
  best_round?: number;
  
  /** ID of the player (if individual leaderboard) */
  player_id?: string;
  
  /** ID of the team (if team leaderboard) */
  team_id?: string;
  
  /** Timestamp when the record was created */
  created_at: string;
  
  /** Timestamp when the record was last updated */
  updated_at: string;
  
  // Joined fields
  player?: Player;
  team?: TournamentTeam;
}

export const ScoringTypeLabels: Record<Tournament['scoring_type'], string> = {
  'net': 'Individual Net',
  'gross': 'Individual Gross',
  'best_ball_2': '2-Person Best Ball',
  'best_ball_4': '4-Person Best Ball',
  'scramble_2': '2-Person Scramble',
  'scramble_4': '4-Person Scramble',
  'scramble_6': '6-Man Scramble',
  'step_away_scramble': 'Step Away Scramble',
  'stableford_2': '2-Person Stableford',
  'stableford_4': '4-Person Stableford',
  'best_3_of_4_net': 'Best 3 of 4 Best Ball',
  'horse_race': 'Horse Race',
};

/**
 * Array of tournament scoring types that require teams
 */
export const TEAM_SCORING_TYPES: TournamentScoringType[] = [
  'best_ball_2',
  'best_ball_4',
  'scramble_2',
  'scramble_4',
  'scramble_6',
  'step_away_scramble',
  'stableford_2',
  'stableford_4',
  'best_3_of_4_net',
  'horse_race',
];

/**
 * Determines if a scoring type requires teams
 */
export const ScoringTypeRequiresTeams = (scoringType: TournamentScoringType): boolean => {
  return TEAM_SCORING_TYPES.includes(scoringType);
};

/**
 * Resolve the scoring type that actually governs a round: the round's own
 * override when set, otherwise the tournament's scoring type. Every entry,
 * scorecard, and leaderboard branch should route on this rather than reading
 * tournament.scoring_type directly, so per-round overrides are honored.
 */
export const effectiveScoringType = (
  round: { scoring_type?: TournamentScoringType | string | null } | null | undefined,
  tournamentScoringType: TournamentScoringType | string | null | undefined,
): TournamentScoringType => {
  const override = round?.scoring_type;
  return ((override && String(override).trim() !== '' ? override : tournamentScoringType) ??
    'net') as TournamentScoringType;
};

/**
 * Maps scoring types to their required team sizes
 */
/**
 * Represents a player's scores for an entire tournament round
 */
export interface PlayerScore {
  /** Unique identifier for the score record */
  id?: string;
  
  /** ID of the tournament */
  tournament_id: string;
  
  /** ID of the tournament round */
  round_id: string;
  
  /** ID of the player */
  player_id: string;

  /** ID of the team (for team-based scoring like scramble_6) */
  team_id?: string;
  
  /** Gross score for the round (total of all holes) */
  gross_score: number | null;
  
  /** Net score for the round (gross - handicap) */
  net_score: number | null;
  
  /** Individual scores for each hole, keyed by hole number */
  hole_scores: { [key: number]: number | null };
  
  /** Whether the player Did Not Finish the round */
  dnf: boolean;
}

export const ScoringTypeTeamSize: Record<TournamentScoringType, number> = {
  'net': 1,
  'gross': 1,
  'best_ball_2': 2,
  'best_ball_4': 4,
  'scramble_2': 2,
  'scramble_4': 4,
  'scramble_6': 6,
  'step_away_scramble': 2,
  'stableford_2': 2,
  'stableford_4': 4,
  'best_3_of_4_net': 4,
  // Horse Race team size is admin-configurable; default 2
  'horse_race': 2,
};

/**
 * User-friendly labels for match formats used in Team Cup tournaments
 */
export const MatchFormatLabels: Record<string, string> = {
  'fourball': 'Four-Ball',
  'foursomes': 'Foursomes',
  'singles': 'Singles',
  'scramble': 'Scramble',
  'best_ball': 'Best Ball',
  'shamble': 'Shamble',
  'individual': 'Individual',
};

/**
 * Get a user-friendly label for a match format
 */
export const getMatchFormatLabel = (format: string): string => {
  return MatchFormatLabels[format] || format;
};
