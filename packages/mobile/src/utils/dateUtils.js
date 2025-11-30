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
