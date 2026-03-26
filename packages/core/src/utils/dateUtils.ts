/**
 * Date Utility Functions
 * 
 * IMPORTANT: Date Handling Standards
 * ==================================
 * 
 * 1. DATABASE STORAGE:
 *    - Match dates: stored as DATE type (YYYY-MM-DD) with NO timezone
 *    - Timestamps: stored as TIMESTAMPTZ in UTC
 * 
 * 2. JAVASCRIPT HANDLING:
 *    - NEVER parse date strings directly with `new Date("YYYY-MM-DD")` 
 *      (treats as UTC and shifts timezone)
 *    - ALWAYS use these utility functions
 * 
 * 3. DISPLAY:
 *    - Use formatDateLocal() for displaying dates
 *    - Use formatDateTimeLocal() for timestamps with time
 */

/**
 * Parse a date string from the database as a local date (no timezone shift)
 * Use this for DATE columns (like match dates)
 * 
 * @param dateString - Date string in YYYY-MM-DD format from database
 * @returns Date object in local timezone
 */
export function parseDateLocal(dateString: string | null | undefined): Date | null {
  if (!dateString) return null;
  
  // Parse as local date by explicitly setting year, month, day
  // This prevents timezone conversion issues
  const [year, month, day] = dateString.split('T')[0].split('-').map(Number);
  return new Date(year, month - 1, day); // month is 0-indexed
}

/**
 * Format a date string from database for display (local timezone)
 * 
 * @param dateString - Date string from database
 * @param options - Intl.DateTimeFormat options
 * @returns Formatted date string
 */
export function formatDateLocal(
  dateString: string | null | undefined,
  options: Intl.DateTimeFormatOptions = { 
    year: 'numeric', 
    month: 'short', 
    day: 'numeric' 
  }
): string {
  const date = parseDateLocal(dateString);
  if (!date) return 'TBD';
  
  return new Intl.DateTimeFormat('en-US', options).format(date);
}

/**
 * Format a date for database storage (YYYY-MM-DD format)
 * Use this when sending dates to the database
 * 
 * @param date - JavaScript Date object
 * @returns Date string in YYYY-MM-DD format
 */
export function formatDateForDB(date: Date | null | undefined): string | null {
  if (!date || !(date instanceof Date) || isNaN(date.getTime())) return null;
  
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  
  return `${year}-${month}-${day}`;
}

/**
 * Parse a timestamp string from database (includes time)
 * Use this for TIMESTAMPTZ columns (like created_at, updated_at)
 * 
 * @param timestampString - ISO timestamp string from database
 * @returns Date object
 */
export function parseTimestamp(timestampString: string | null | undefined): Date | null {
  if (!timestampString) return null;
  return new Date(timestampString); // ISO timestamps parse correctly
}

/**
 * Format a timestamp for display with date and time
 * 
 * @param timestampString - ISO timestamp string from database
 * @param options - Intl.DateTimeFormat options
 * @returns Formatted date/time string
 */
export function formatDateTimeLocal(
  timestampString: string | null | undefined,
  options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  }
): string {
  const date = parseTimestamp(timestampString);
  if (!date) return 'N/A';
  
  return new Intl.DateTimeFormat('en-US', options).format(date);
}

/**
 * Get today's date formatted for database
 * 
 * @returns Today's date in YYYY-MM-DD format
 */
export function getTodayForDB(): string {
  return formatDateForDB(new Date())!;
}

/**
 * Check if a date is in the past (compared to today)
 * 
 * @param dateString - Date string from database
 * @returns True if the date is before today
 */
export function isDateInPast(dateString: string | null | undefined): boolean {
  const date = parseDateLocal(dateString);
  if (!date) return false;
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  date.setHours(0, 0, 0, 0);
  
  return date < today;
}

/**
 * Check if a date is in the future (compared to today)
 * 
 * @param dateString - Date string from database
 * @returns True if the date is after today
 */
export function isDateInFuture(dateString: string | null | undefined): boolean {
  const date = parseDateLocal(dateString);
  if (!date) return false;
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  date.setHours(0, 0, 0, 0);
  
  return date > today;
}

export function computeTournamentStatus(
  startDateString: string | null | undefined,
  endDateString: string | null | undefined,
  now: Date = new Date()
): 'scheduled' | 'in_progress' | 'completed' {
  if (!startDateString || !endDateString) return 'scheduled';

  const startParts = startDateString.split('T')[0].split('-').map(Number);
  const endParts = endDateString.split('T')[0].split('-').map(Number);
  if (startParts.length !== 3 || endParts.length !== 3) return 'scheduled';

  const [startYear, startMonth, startDay] = startParts;
  const [endYear, endMonth, endDay] = endParts;

  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = dtf.formatToParts(now);
  const getPart = (type: Intl.DateTimeFormatPartTypes) => {
    const value = parts.find(p => p.type === type)?.value;
    return value ? Number(value) : NaN;
  };

  const nowYear = getPart('year');
  const nowMonth = getPart('month');
  const nowDay = getPart('day');
  const nowHour = getPart('hour');
  const nowMinute = getPart('minute');
  const nowSecond = getPart('second');

  const cmpYmd = (a: [number, number, number], b: [number, number, number]) => {
    if (a[0] !== b[0]) return a[0] - b[0];
    if (a[1] !== b[1]) return a[1] - b[1];
    return a[2] - b[2];
  };

  const nowYmd: [number, number, number] = [nowYear, nowMonth, nowDay];
  const startYmd: [number, number, number] = [startYear, startMonth, startDay];
  const endYmd: [number, number, number] = [endYear, endMonth, endDay];

  const ymdVsStart = cmpYmd(nowYmd, startYmd);
  if (ymdVsStart < 0) return 'scheduled';
  if (ymdVsStart === 0) {
    // Scheduled until 6:00 AM ET on the first tournament day
    if (nowHour < 6) {
      return 'scheduled';
    }
  }

  // Completed at midnight ET after the last tournament day
  const ymdVsEnd = cmpYmd(nowYmd, endYmd);
  if (ymdVsEnd > 0) return 'completed';

  return 'in_progress';
}
