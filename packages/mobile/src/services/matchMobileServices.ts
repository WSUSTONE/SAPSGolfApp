// matchServices.ts
// Central location for all match-related service functions
import { SupabaseClient } from '@supabase/supabase-js';
import { MatchServices } from '../../shared/src/services/matchServices';
// import type { TeamInfo } from '@saps-golf/shared'; // Not currently used

export interface MobileMatchCard {
  id: string;
  home_team: { id: string; name: string };
  away_team: { id: string; name: string };
  date: string;
  tee_time: string;
  course: { id: string; name: string };
  status: 'upcoming' | 'completed';
}

export class MatchMobileServices {
  supabase: SupabaseClient;
  matchServices: MatchServices;
  constructor(supabase: SupabaseClient) {
    this.supabase = supabase;
    this.matchServices = new MatchServices(supabase);
  }

  /**
   * Get all upcoming matches for the player's team(s).
   */
  async getUpcomingMatchesForPlayer(playerId: string): Promise<MobileMatchCard[]> {
    return this.matchServices.getUpcomingMatchesForPlayer(playerId);
  }

  /**
   * Get all completed matches for the player (from player_matches table).
   */
  async getCompletedMatchesForPlayer(playerId: string): Promise<MobileMatchCard[]> {
    return this.matchServices.getCompletedMatchesForPlayer(playerId);
  }
}

export default MatchMobileServices;
