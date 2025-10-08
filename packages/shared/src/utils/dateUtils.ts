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
