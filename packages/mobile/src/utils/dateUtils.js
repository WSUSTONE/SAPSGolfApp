/**
 * Date Utility Functions for Mobile App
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
 *    - Use parseDateLocal() when you need a Date object
 */

/**
 * Parse a date string from the database as a local date (no timezone shift)
 * Use this for DATE columns (like match dates, tournament dates)
 * 
 * @param {string|null|undefined} dateString - Date string in YYYY-MM-DD format from database
 * @returns {Date|null} Date object in local timezone
 */
export function parseDateLocal(dateString) {
  if (!dateString) return null;
  
  // Parse as local date by explicitly setting year, month, day
  // This prevents timezone conversion issues
  const [year, month, day] = dateString.split('T')[0].split('-').map(Number);
  return new Date(year, month - 1, day); // month is 0-indexed
}

/**
 * Format a date string from database for display (local timezone)
 * 
 * @param {string|null|undefined} dateString - Date string from database
 * @param {Object} options - Intl.DateTimeFormat options
 * @returns {string} Formatted date string
 */
export function formatDateLocal(
  dateString,
  options = { 
    year: 'numeric', 
    month: 'short', 
    day: 'numeric' 
  }
) {
  const date = parseDateLocal(dateString);
  if (!date) return 'TBD';
  
  return new Intl.DateTimeFormat('en-US', options).format(date);
}

/**
 * Format a date with weekday for display
 * 
 * @param {string|null|undefined} dateString - Date string from database
 * @returns {string} Formatted date string with weekday
 */
export function formatDateWithWeekday(dateString) {
  return formatDateLocal(dateString, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Format a date for database storage (YYYY-MM-DD format)
 * Use this when sending dates to the database
 * 
 * @param {Date|null|undefined} date - JavaScript Date object
 * @returns {string|null} Date string in YYYY-MM-DD format
 */
export function formatDateForDB(date) {
  if (!date || !(date instanceof Date) || isNaN(date.getTime())) return null;
  
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  
  return `${year}-${month}-${day}`;
}

/**
 * Check if a date is in the past
 * 
 * @param {string|null|undefined} dateString - Date string from database
 * @returns {boolean} True if the date is before today
 */
export function isDateInPast(dateString) {
  const date = parseDateLocal(dateString);
  if (!date) return false;
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  return date < today;
}

/**
 * Check if a date is in the future
 * 
 * @param {string|null|undefined} dateString - Date string from database
 * @returns {boolean} True if the date is after today
 */
export function isDateInFuture(dateString) {
  const date = parseDateLocal(dateString);
  if (!date) return false;
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  return date > today;
}

/**
 * Check if a date is today
 * 
 * @param {string|null|undefined} dateString - Date string from database
 * @returns {boolean} True if the date is today
 */
export function isDateToday(dateString) {
  const date = parseDateLocal(dateString);
  if (!date) return false;
  
  const today = new Date();
  return date.getFullYear() === today.getFullYear() &&
         date.getMonth() === today.getMonth() &&
         date.getDate() === today.getDate();
}

/**
 * Format a time-only string from the database (e.g. "15:00:00") into a
 * human-readable 12-hour time (e.g. "3:00 PM").
 *
 * player_matches.tee_time is stored as a PostgreSQL TIME value and arrives
 * as a plain "HH:MM:SS" string — NOT a full timestamp.  Passing it to
 * `new Date()` produces an Invalid Date, so we parse it manually here.
 *
 * @param {string|null|undefined} timeString - Time string in "HH:MM:SS" or "HH:MM" format
 * @returns {string|null} Formatted time string, or null if input is falsy
 */
export function formatTeeTime(timeString) {
  if (!timeString) return null;
  const parts = timeString.split(':');
  if (parts.length < 2) return timeString;
  const h = parseInt(parts[0], 10);
  const m = parts[1].padStart(2, '0');
  if (isNaN(h)) return timeString;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 || 12;
  return `${hour}:${m} ${period}`;
}

export function computeTournamentStatus(startDateString, endDateString, now = new Date()) {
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
  const getPart = (type) => {
    const value = parts.find(p => p.type === type)?.value;
    return value ? Number(value) : NaN;
  };

  const nowYear = getPart('year');
  const nowMonth = getPart('month');
  const nowDay = getPart('day');
  const nowHour = getPart('hour');

  const cmpYmd = (a, b) => {
    if (a[0] !== b[0]) return a[0] - b[0];
    if (a[1] !== b[1]) return a[1] - b[1];
    return a[2] - b[2];
  };

  const nowYmd = [nowYear, nowMonth, nowDay];
  const startYmd = [startYear, startMonth, startDay];
  const endYmd = [endYear, endMonth, endDay];

  const ymdVsStart = cmpYmd(nowYmd, startYmd);
  if (ymdVsStart < 0) return 'scheduled';
  if (ymdVsStart === 0 && nowHour < 6) return 'scheduled';

  const ymdVsEnd = cmpYmd(nowYmd, endYmd);
  if (ymdVsEnd > 0) return 'completed';

  return 'in_progress';
}
