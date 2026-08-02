import { parseDateLocal } from '@saps-golf/core';

/**
 * A tournament session's scorecard is view-only until the round's date.
 * Editable on the session date and after; locked before. `canEditAnytime`
 * (admin in admin mode) bypasses the lock. Unscheduled rounds are never locked.
 */
export function isSessionLocked(
  roundDate: string | null | undefined,
  canEditAnytime: boolean,
): boolean {
  if (canEditAnytime) return false;
  const d = roundDate ? parseDateLocal(roundDate) : null;
  if (!d) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return d > today;
}
