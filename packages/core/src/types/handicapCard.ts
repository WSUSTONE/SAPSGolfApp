/**
 * Handicap Card Types
 * 
 * Types for the get_player_handicap_card RPC function
 */

export interface HandicapCardRound {
  round_date: string | null;
  course_name: string | null;
  tee_name: string | null;
  gross_total: number | null;
  adjusted_gross_total: number | null;
  differential: number | null;
}

export type HandicapCard = HandicapCardRound[];
