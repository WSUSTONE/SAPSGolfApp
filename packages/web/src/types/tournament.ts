export interface Tournament {
  id: string;
  name: string;
  description?: string;
  season_id: string;
  start_date: string;
  end_date: string;
  status: 'scheduled' | 'in_progress' | 'completed';
  scoring_type: 'net' | 'gross' | 'best_ball_2' | 'best_ball_4' | 
    'scramble_2' | 'scramble_4' | 'step_away_scramble' | 
    'stableford_2' | 'stableford_4';
  team_size?: 2 | 4;
  course_id?: string;
  created_at?: string;
  updated_at?: string;
  
  // Joined fields from Supabase relations
  seasons?: {
    name: string;
  };
  courses?: {
    name: string;
    city?: string;
    state?: string;
    country?: string;
  };
}

export interface TournamentTeam {
  id: string;
  tournament_id: string;
  name: string;
  total_score?: number;
  position?: number;
  created_at?: string;
  updated_at?: string;
}

export interface TournamentPlayer {
  id: string;
  tournament_id: string;
  player_id: string;
  team_id?: string;
  handicap?: number;
  total_score?: number;
  position?: number;
  created_at?: string;
  updated_at?: string;
  // Extended properties for UI
  player?: {
    name: string;
    email?: string;
    index?: number;
  };
}

export interface TournamentRound {
  id: string;
  tournament_id: string;
  round_number: number;
  date: string;
  status: 'scheduled' | 'in_progress' | 'completed';
  created_at?: string;
  updated_at?: string;
}

export interface TournamentScore {
  id: string;
  tournament_id: string;
  round_id: string;
  player_id: string;
  team_id?: string;
  hole_number: number;
  score: number;
  created_at?: string;
  updated_at?: string;
}

export const ScoringTypeLabels: Record<Tournament['scoring_type'], string> = {
  'net': 'Individual Net',
  'gross': 'Individual Gross',
  'best_ball_2': '2-Person Best Ball',
  'best_ball_4': '4-Person Best Ball',
  'scramble_2': '2-Person Scramble',
  'scramble_4': '4-Person Scramble',
  'step_away_scramble': 'Step Away Scramble',
  'stableford_2': '2-Person Stableford',
  'stableford_4': '4-Person Stableford'
};

export const ScoringTypeRequiresTeams = (scoringType: Tournament['scoring_type']): boolean => {
  return scoringType !== 'net' && scoringType !== 'gross';
};

export const ScoringTypeTeamSize = (scoringType: Tournament['scoring_type']): number | null => {
  if (scoringType.includes('_2')) return 2;
  if (scoringType.includes('_4') || scoringType === 'step_away_scramble') return 4;
  return null;
};
