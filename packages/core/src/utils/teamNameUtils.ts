/**
 * Utility functions for team name formatting and normalization
 */

/**
 * Pads numbers in team names with leading zeros for proper alphabetical sorting.
 * Examples:
 *   "Team 1" -> "Team 01"
 *   "Team 10" -> "Team 10"
 *   "Team 5 Alpha" -> "Team 05 Alpha"
 *   "Eagles" -> "Eagles" (unchanged)
 * 
 * @param teamName - The team name to normalize
 * @param maxDigits - Maximum digits to pad to (default: 2)
 * @returns Normalized team name with padded numbers
 */
export function normalizeTeamName(teamName: string, maxDigits: number = 2): string {
  if (!teamName) return teamName;

  // Replace standalone numbers (1-2 digits) with zero-padded versions
  // This regex matches numbers that are:
  // - At the start of string or preceded by space/non-digit
  // - 1-2 digits long
  // - Followed by end of string or space/non-digit
  return teamName.replace(/(\D|^)(\d{1,2})(?=\D|$)/g, (match, prefix, number) => {
    const paddedNumber = number.padStart(maxDigits, '0');
    return `${prefix}${paddedNumber}`;
  });
}

/**
 * Suggests a normalized team name if the input contains unpadded numbers.
 * Returns null if no normalization is needed.
 * 
 * @param teamName - The team name to check
 * @returns Suggested normalized name or null if no change needed
 */
export function suggestNormalizedTeamName(teamName: string): string | null {
  if (!teamName) return null;
  
  const normalized = normalizeTeamName(teamName);
  return normalized !== teamName ? normalized : null;
}

/**
 * Checks if a team name contains unpadded single-digit numbers
 * 
 * @param teamName - The team name to check
 * @returns True if the name contains unpadded numbers
 */
export function hasUnpaddedNumbers(teamName: string): boolean {
  if (!teamName) return false;
  
  // Check for single-digit numbers that aren't already padded
  return /(\D|^)(\d)(?=\D|$)/.test(teamName);
}
