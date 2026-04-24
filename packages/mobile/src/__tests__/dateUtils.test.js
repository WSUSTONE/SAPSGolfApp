'use strict';

const {
  parseDateLocal,
  formatDateForDB,
  formatDateLocal,
  formatDateWithWeekday,
  isDateInPast,
  isDateInFuture,
  isDateToday,
  formatTeeTime,
  computeTournamentStatus,
} = require('../utils/dateUtils');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Returns today's date as "YYYY-MM-DD" using the same local construction
 *  that parseDateLocal uses, so our tests don't depend on formatDateForDB. */
function todayString() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Shift today by `deltaDays` and return as "YYYY-MM-DD". */
function relativeDateString(deltaDays) {
  const d = new Date();
  d.setDate(d.getDate() + deltaDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// ---------------------------------------------------------------------------
// parseDateLocal
// ---------------------------------------------------------------------------

describe('parseDateLocal', () => {
  test('returns null for null', () => expect(parseDateLocal(null)).toBeNull());
  test('returns null for undefined', () => expect(parseDateLocal(undefined)).toBeNull());
  test('returns null for empty string', () => expect(parseDateLocal('')).toBeNull());

  test('parses YYYY-MM-DD as local date with correct year/month/day', () => {
    const d = parseDateLocal('2026-03-15');
    expect(d).toBeInstanceOf(Date);
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(2);   // 0-indexed: March = 2
    expect(d.getDate()).toBe(15);
  });

  test('strips the timestamp portion of a YYYY-MM-DDTHH:MM:SSZ string', () => {
    const d = parseDateLocal('2026-07-04T15:00:00Z');
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(6);   // July = 6
    expect(d.getDate()).toBe(4);
  });

  test('handles January correctly (month 0)', () => {
    const d = parseDateLocal('2026-01-01');
    expect(d.getMonth()).toBe(0);
    expect(d.getDate()).toBe(1);
  });

  test('handles December correctly (month 11)', () => {
    const d = parseDateLocal('2026-12-31');
    expect(d.getMonth()).toBe(11);
    expect(d.getDate()).toBe(31);
  });

  test('handles single-digit day in padded string', () => {
    const d = parseDateLocal('2026-06-05');
    expect(d.getDate()).toBe(5);
  });
});

// ---------------------------------------------------------------------------
// formatDateForDB
// ---------------------------------------------------------------------------

describe('formatDateForDB', () => {
  test('returns null for null', () => expect(formatDateForDB(null)).toBeNull());
  test('returns null for undefined', () => expect(formatDateForDB(undefined)).toBeNull());
  test('returns null for Invalid Date', () => expect(formatDateForDB(new Date('not-a-date'))).toBeNull());
  test('returns null for a non-Date value', () => expect(formatDateForDB('2026-03-15')).toBeNull());

  test('formats a Date as YYYY-MM-DD', () => {
    expect(formatDateForDB(new Date(2026, 2, 15))).toBe('2026-03-15');
  });

  test('zero-pads single-digit month', () => {
    expect(formatDateForDB(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  test('zero-pads single-digit day', () => {
    expect(formatDateForDB(new Date(2026, 5, 7))).toBe('2026-06-07');
  });

  test('round-trips with parseDateLocal', () => {
    const original = '2026-11-28';
    const parsed = parseDateLocal(original);
    expect(formatDateForDB(parsed)).toBe(original);
  });
});

// ---------------------------------------------------------------------------
// formatDateLocal
// ---------------------------------------------------------------------------

describe('formatDateLocal', () => {
  test('returns "TBD" for null', () => expect(formatDateLocal(null)).toBe('TBD'));
  test('returns "TBD" for undefined', () => expect(formatDateLocal(undefined)).toBe('TBD'));

  test('returns a non-empty string for a valid date', () => {
    const result = formatDateLocal('2026-05-01');
    expect(typeof result).toBe('string');
    expect(result.length).toBeGreaterThan(0);
    expect(result).not.toBe('TBD');
  });

  test('includes the year in the default format', () => {
    expect(formatDateLocal('2026-05-01')).toContain('2026');
  });

  test('uses custom Intl options when provided', () => {
    const result = formatDateLocal('2026-05-01', { year: 'numeric' });
    expect(result).toContain('2026');
  });
});

// ---------------------------------------------------------------------------
// formatDateWithWeekday
// ---------------------------------------------------------------------------

describe('formatDateWithWeekday', () => {
  test('returns "TBD" for null', () => expect(formatDateWithWeekday(null)).toBe('TBD'));

  test('includes the abbreviated weekday name', () => {
    // 2026-05-01 is a Friday
    const result = formatDateWithWeekday('2026-05-01');
    expect(result).toContain('Fri');
  });

  test('includes the abbreviated month name', () => {
    const result = formatDateWithWeekday('2026-05-01');
    expect(result).toContain('May');
  });
});

// ---------------------------------------------------------------------------
// isDateInPast
// ---------------------------------------------------------------------------

describe('isDateInPast', () => {
  test('returns false for null', () => expect(isDateInPast(null)).toBe(false));
  test('returns false for undefined', () => expect(isDateInPast(undefined)).toBe(false));

  test('returns true for a clearly past date', () => {
    expect(isDateInPast('1990-01-01')).toBe(true);
  });

  test('returns false for a clearly future date', () => {
    expect(isDateInPast('2099-12-31')).toBe(false);
  });

  test('returns false for today (today is not in the past)', () => {
    expect(isDateInPast(todayString())).toBe(false);
  });

  test('returns true for yesterday', () => {
    expect(isDateInPast(relativeDateString(-1))).toBe(true);
  });

  test('returns false for tomorrow', () => {
    expect(isDateInPast(relativeDateString(1))).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// isDateInFuture
// ---------------------------------------------------------------------------

describe('isDateInFuture', () => {
  test('returns false for null', () => expect(isDateInFuture(null)).toBe(false));
  test('returns false for undefined', () => expect(isDateInFuture(undefined)).toBe(false));

  test('returns false for a clearly past date', () => {
    expect(isDateInFuture('1990-01-01')).toBe(false);
  });

  test('returns true for a clearly future date', () => {
    expect(isDateInFuture('2099-12-31')).toBe(true);
  });

  test('returns false for today (today is not in the future)', () => {
    expect(isDateInFuture(todayString())).toBe(false);
  });

  test('returns false for yesterday', () => {
    expect(isDateInFuture(relativeDateString(-1))).toBe(false);
  });

  test('returns true for tomorrow', () => {
    expect(isDateInFuture(relativeDateString(1))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// isDateToday
// ---------------------------------------------------------------------------

describe('isDateToday', () => {
  test('returns false for null', () => expect(isDateToday(null)).toBe(false));
  test('returns false for undefined', () => expect(isDateToday(undefined)).toBe(false));

  test('returns true for today', () => {
    expect(isDateToday(todayString())).toBe(true);
  });

  test('returns false for yesterday', () => {
    expect(isDateToday(relativeDateString(-1))).toBe(false);
  });

  test('returns false for tomorrow', () => {
    expect(isDateToday(relativeDateString(1))).toBe(false);
  });

  test('returns false for a clearly past date', () => {
    expect(isDateToday('2000-06-15')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// formatTeeTime
// ---------------------------------------------------------------------------

describe('formatTeeTime', () => {
  test('returns null for null', () => expect(formatTeeTime(null)).toBeNull());
  test('returns null for undefined', () => expect(formatTeeTime(undefined)).toBeNull());
  test('returns null for empty string', () => expect(formatTeeTime('')).toBeNull());

  test('formats afternoon time correctly', () => {
    expect(formatTeeTime('15:00:00')).toBe('3:00 PM');
  });

  test('formats morning time correctly', () => {
    expect(formatTeeTime('09:30:00')).toBe('9:30 AM');
  });

  test('formats noon correctly (12:00 PM, not 0:00 PM)', () => {
    expect(formatTeeTime('12:00:00')).toBe('12:00 PM');
  });

  test('formats midnight correctly (12:00 AM, not 0:00 AM)', () => {
    expect(formatTeeTime('00:00:00')).toBe('12:00 AM');
  });

  test('handles HH:MM without seconds', () => {
    expect(formatTeeTime('14:45')).toBe('2:45 PM');
  });

  test('zero-pads minutes', () => {
    expect(formatTeeTime('08:05:00')).toBe('8:05 AM');
  });

  test('formats 12:30 PM correctly', () => {
    expect(formatTeeTime('12:30:00')).toBe('12:30 PM');
  });

  test('passes through malformed string with no colon', () => {
    expect(formatTeeTime('invalid')).toBe('invalid');
  });
});

// ---------------------------------------------------------------------------
// computeTournamentStatus
// ---------------------------------------------------------------------------

describe('computeTournamentStatus', () => {
  const START = '2026-05-01';
  const END   = '2026-05-03';

  // America/New_York in May = EDT = UTC-4
  // 6 AM ET = 10:00 UTC
  const before5am  = new Date('2026-05-01T09:59:00Z'); // 05:59 ET — before 6 AM boundary
  const after6am   = new Date('2026-05-01T10:01:00Z'); // 06:01 ET — past boundary
  const midDay2    = new Date('2026-05-02T14:00:00Z'); // May 2, 10 AM ET — mid-tournament
  const afterEnd   = new Date('2026-05-04T14:00:00Z'); // May 4 — after end date
  const beforeStart = new Date('2026-04-30T14:00:00Z'); // April 30 — before start

  test('returns "scheduled" when start and end are missing', () => {
    expect(computeTournamentStatus(null, null)).toBe('scheduled');
  });

  test('returns "scheduled" when start is missing', () => {
    expect(computeTournamentStatus(null, END)).toBe('scheduled');
  });

  test('returns "scheduled" when now is before the start date', () => {
    expect(computeTournamentStatus(START, END, beforeStart)).toBe('scheduled');
  });

  test('returns "scheduled" on the start date before 6 AM ET', () => {
    expect(computeTournamentStatus(START, END, before5am)).toBe('scheduled');
  });

  test('returns "in_progress" on the start date at/after 6 AM ET', () => {
    expect(computeTournamentStatus(START, END, after6am)).toBe('in_progress');
  });

  test('returns "in_progress" during the tournament', () => {
    expect(computeTournamentStatus(START, END, midDay2)).toBe('in_progress');
  });

  test('returns "completed" after the end date', () => {
    expect(computeTournamentStatus(START, END, afterEnd)).toBe('completed');
  });

  test('handles timestamp-format date strings (strips the time part)', () => {
    expect(computeTournamentStatus(
      '2026-05-01T00:00:00Z',
      '2026-05-03T00:00:00Z',
      afterEnd
    )).toBe('completed');
  });
});
