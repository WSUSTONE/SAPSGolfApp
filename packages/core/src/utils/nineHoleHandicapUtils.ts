import { SupabaseClient } from '@supabase/supabase-js';

export interface NineHoleRatingData {
  slope: number;
  rating: number;
  par: number;
}

/**
 * Get the appropriate tee for 9-hole play based on course, tee name, and nine played
 * Uses single tee record with front_nine_* and back_nine_* columns
 */
export async function getNineHoleTeeData(
  courseId: string,
  teeColor: string,
  ninePlayed: 'front' | 'back',
  supabase: SupabaseClient
): Promise<NineHoleRatingData | null> {
  try {

    // Look for tee record by name (e.g., "Blue")
    const { data: teeData, error: teeError } = await supabase
      .from('tees')
      .select('front_nine_slope, front_nine_rating, back_nine_slope, back_nine_rating, par_front, par_back, slope, rating')
      .eq('course_id', courseId)
      .eq('name', teeColor)
      .single() as any;

    if (teeError || !teeData) {
      console.error(`No tee data found for course ${courseId}, tee ${teeColor}:`, teeError);
      return null;
    }

    // Use specific front/back data if available, otherwise fall back to
    // 18-hole data. Note the asymmetry: a nine-hole RATING is about half the
    // 18-hole rating (front + back sum to it), but a nine-hole SLOPE is
    // roughly the SAME magnitude as the 18-hole slope, not half of it —
    // e.g. Great Blue GREEN is 140 over 18 and 137 over the front nine.
    // Halving the slope here produced course handicaps about 50% too low.
    if (ninePlayed === 'front') {
      return {
        slope: teeData.front_nine_slope || teeData.slope || 113,
        rating: teeData.front_nine_rating || ((teeData.rating || 72) / 2),
        par: teeData.par_front || 36
      };
    } else {
      return {
        slope: teeData.back_nine_slope || teeData.slope || 113,
        rating: teeData.back_nine_rating || ((teeData.rating || 72) / 2),
        par: teeData.par_back || 36
      };
    }
  } catch (error) {
    console.error('Error fetching nine-hole tee data:', error);
    return null;
  }
}

/**
 * Calculate course handicap for 9-hole play using USGA formula
 */
export function calculateNineHoleCourseHandicap(
  playerIndex: number,
  nineHoleSlope: number,
  nineHoleRating: number,
  par: number = 36
): number {
  // USGA formula: Course Handicap = (Handicap Index × Slope Rating ÷ 113) + (Course Rating - Par)
  const baseHandicap = (playerIndex * nineHoleSlope) / 113;
  const ratingAdjustment = nineHoleRating - par;
  const courseHandicap = Math.round(baseHandicap + ratingAdjustment);
  
  return Math.max(0, courseHandicap); // Ensure non-negative
}

/**
 * Get course handicap for a player's 9-hole round
 */
export async function getPlayerNineHoleCourseHandicap(
  playerIndex: number,
  courseId: string,
  teeColor: string,
  ninePlayed: 'front' | 'back',
  supabase: SupabaseClient
): Promise<number> {
  const teeData = await getNineHoleTeeData(courseId, teeColor, ninePlayed, supabase);
  
  if (!teeData) {
    console.warn('Could not get tee data, using default handicap calculation');
    // Fallback to simple calculation
    return Math.round((playerIndex * 113) / 113); // Essentially just the player index rounded
  }

  return calculateNineHoleCourseHandicap(
    playerIndex,
    teeData.slope,
    teeData.rating,
    teeData.par
  );
}
