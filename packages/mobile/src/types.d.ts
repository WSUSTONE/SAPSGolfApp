// Type declarations for React Native and third-party packages
declare module 'react-native';
declare module 'react-native-paper';
declare module '@react-navigation/native';
declare module '@react-navigation/stack';
declare module 'react-native-safe-area-context';
declare module 'react-native-vector-icons/*';

// Type declarations for our shared package
declare module '@saps-golf/shared/src/utils/scoreCalculation' {
  export function playerGetsStroke(handicap: number, strokeIndex: number): number;
  export function calculateNetScore(grossScore: number, getsStroke: boolean): number;
  export function calculateHolePoints(player1Net: number, player2Net: number): { player1Points: number, player2Points: number };
  export function calculateTotalPoints(
    holePoints: { hole: number, player1Points: number, player2Points: number }[], 
    player1TotalNet: number, 
    player2TotalNet: number
  ): { player1Points: number, player2Points: number };
}

// Types for Supabase data
interface Player {
  id: string;
  name: string;
  index: number;
}

interface Team {
  id: string;
  name: string;
}

interface Course {
  id: string;
  name: string;
}

interface Match {
  id: string;
  date: string;
  tee_time?: string;
  course_id?: string;
  course?: Course;
  home_team_id: string;
  away_team_id: string;
  home_team?: Team;
  away_team?: Team;
  home_team_score?: number;
  away_team_score?: number;
  status: 'scheduled' | 'in_progress' | 'completed';
  week_number?: number;
}

interface PlayerMatch {
  id: string;
  player_id: string;
  team_id: string;
  position: number;
  nine_played: 'front' | 'back';
  match: Match;
  player: Player;
  team: Team;
}

// Augment the route params to include navigation params
declare namespace ReactNavigation {
  export interface RootParamList {
    ScorecardScreen: { matchId: string; playerId: string };
  }
}

// Make TypeScript understand that properties exist on certain objects
interface SupabasePlayerMatchResult {
  id: string;
  player_id: string;
  team_id: string;
  position: number;
  nine_played?: 'front' | 'back';
  match?: {
    id: string;
    date: string;
    course?: {
      id: string;
      name: string;
    };
  };
  player?: {
    id: string;
    name: string;
    index?: number;
  };
  team?: {
    id: string;
    name: string;
  };
}
