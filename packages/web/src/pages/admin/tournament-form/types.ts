import {
  Tournament,
  TournamentFormatCategory,
  TournamentFormatSubtype,
} from '@saps-golf/core';

export type TeamConfigState = {
  team_size?: number;
  total_teams?: number;
  roster_type?: string;
  points_rule?: string;
  allow_substitutions?: boolean;
  notes?: string;
  total_points_available?: string;
  default_points_to_win?: string;
  defending_champion_advantage?: string;
  last_champion?: string;
};

export type IndividualConfigState = {
  tee_time_interval_minutes?: string;
  cut_line?: string;
  handicap_adjustment_rule?: string;
  notes?: string;
  hole_count?: '9' | '18';
  nine_hole_selection?: 'front' | 'back';
  max_handicap?: string;
  /** Custom scramble handicap percentages (0-100), ordered lowest to highest index. */
  scramble_percentages?: string[];
};

export type ScheduleSessionState = {
  id?: string;
  session_number: number;
  name: string;
  match_format: string;
  is_team_format?: boolean;
  max_matches?: string;
  points_per_match?: string;
};

export type ScheduleDayState = {
  id?: string;
  day_number: number;
  date: string;
  course_id?: string;
  sessions: ScheduleSessionState[];
};

export const DEFAULT_TOURNAMENT: Partial<Tournament> = {
  name: '',
  description: '',
  season_id: '',
  start_date: new Date().toISOString().split('T')[0],
  end_date: new Date().toISOString().split('T')[0],
  status: 'scheduled',
  scoring_type: 'net',
  team_size: undefined,
  course_id: undefined,
  format_category: 'individual',
  format_subtype: 'stroke_play',
};

export const FORMAT_SUBTYPE_OPTIONS: Record<
  TournamentFormatCategory,
  { value: TournamentFormatSubtype; label: string }[]
> = {
  individual: [
    { value: 'stroke_play', label: 'Stroke Play' },
    { value: 'match_play', label: 'Match Play' },
    { value: 'scramble', label: 'Scramble' },
    { value: 'skins', label: 'Skins' },
  ],
  team: [
    { value: 'scramble', label: 'Scramble' },
    { value: 'best_ball', label: 'Best Ball' },
    { value: 'best_3_of_4', label: 'Best 3 of 4 Best Ball' },
    { value: 'stableford', label: 'Stableford' },
    { value: 'team_cup_play', label: 'Team Cup Play' },
    { value: 'horse_race', label: 'Horse Race' },
  ],
};

export const MATCH_FORMAT_OPTIONS = [
  { value: 'fourball', label: 'Four-Ball' },
  { value: 'foursomes', label: 'Foursomes' },
  { value: 'singles', label: 'Singles' },
  { value: 'scramble', label: 'Scramble' },
  { value: 'best_ball', label: 'Best Ball' },
  { value: 'shamble', label: 'Shamble' },
];

export const ROSTER_TYPES = [
  { value: 'fixed', label: 'Fixed Roster' },
  { value: 'rolling', label: 'Rolling Lineup' },
  { value: 'flex', label: 'Flexible / Subs' },
];
