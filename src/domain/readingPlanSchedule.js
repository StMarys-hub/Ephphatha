/**
 * EPHPHATHA DOMAIN LAYER: READING PLAN START DATE & CURRENT-DAY SCHEDULE ENGINE
 * Pure Domain Logic (Zero DOM / Network coupling).
 *
 * Allows any reader to start the 365-day Salvation History plan on any calendar date
 * (defaulting to January 1 of the current local year) and deterministically computes:
 *  - Which plan Day (1..365) corresponds to "Today" in the reader's local calendar
 *  - The exact calendar date mapped to any plan Day (1..365)
 *  - Safe handling of leap years, DST transitions, future start dates, and post-365 cycles
 */

export const READING_START_DATE_STORAGE_KEY = 'ephphatha_reading_start_date';
export const READING_START_DATE_DIRTY_KEY = 'ephphatha_reading_start_date_dirty';
export const MIN_START_YEAR = 2000;
export const MAX_START_YEAR = 2100;
const MS_PER_UTC_DAY = 86400000;

/**
 * Formats a local Date instance as strict YYYY-MM-DD using local calendar fields
 * (never UTC toISOString(), which shifts dates for non-UTC timezones).
 */
export function formatLocalDateIso(date = new Date()) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Returns the default 1st day of reading: January 1 of the current local year.
 */
export function getDefaultReadingStartDateIso(now = new Date()) {
  const d = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  return `${d.getFullYear()}-01-01`;
}

/**
 * Strictly validates and parses a YYYY-MM-DD string into { year, month, day, iso }.
 * Rejects impossible calendar dates (e.g. 2026-02-30), out-of-range years, and non-strings.
 */
export function parseValidIsoDate(raw, { minYear = MIN_START_YEAR, maxYear = MAX_START_YEAR } = {}) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < minYear || year > maxYear) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  // Verify calendar round-trip in UTC (catches Feb 29 on non-leap years, Apr 31, etc.)
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }

  return {
    year,
    month,
    day,
    iso: `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  };
}

/**
 * Resolves the effective reading start date ISO string.
 * Falls back to Jan 1 of the current local year if customStartIso is empty or invalid.
 */
export function resolveReadingStartDateIso(customStartIso, now = new Date()) {
  const parsed = parseValidIsoDate(customStartIso);
  if (parsed) return parsed.iso;
  return getDefaultReadingStartDateIso(now);
}

/**
 * Computes whole calendar days between two validated YYYY-MM-DD strings using UTC midnight
 * (completely immune to local Daylight Saving Time 23h/25h transitions).
 */
export function diffCalendarDays(startIso, endIso) {
  const a = parseValidIsoDate(startIso, { minYear: 1900, maxYear: 9999 });
  const b = parseValidIsoDate(endIso, { minYear: 1900, maxYear: 9999 });
  if (!a || !b) return 0;
  const utcA = Date.UTC(a.year, a.month - 1, a.day);
  const utcB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((utcB - utcA) / MS_PER_UTC_DAY);
}

/**
 * Computes the reader's scheduled "Today" status and Day Number (1..365)
 * based on their 1st day of reading.
 *
 * Edge-case handling:
 *  - Future start date (diff < 0): status = 'upcoming', scheduledDay = null, daysUntilStart = -diff
 *  - Active 365-day window (0 <= diff <= 364): status = 'active', scheduledDay = diff + 1
 *  - Leap-year Dec 31 when using default Jan 1 (diff === 365 on a leap year):
 *    treated as Day 365 ('active', isLeapYearDay366 = true) so default Jan 1 readers still see Today on Day 365.
 *  - Past 365-day plan (diff >= 365 otherwise): status = 'completed_cycle', scheduledDay = null, daysPastEnd = diff - 364
 */
export function getReadingScheduleToday(customStartIso = '', now = new Date()) {
  const parsedCustom = parseValidIsoDate(customStartIso);
  const defaultIso = getDefaultReadingStartDateIso(now);
  const startDateIso = parsedCustom ? parsedCustom.iso : defaultIso;
  const isDefaultStart = !parsedCustom || parsedCustom.iso === defaultIso;
  const todayIso = formatLocalDateIso(now);

  const dayOffset = diffCalendarDays(startDateIso, todayIso);

  if (dayOffset < 0) {
    return {
      status: 'upcoming',
      scheduledDay: null,
      rawDayNumber: dayOffset + 1,
      daysUntilStart: Math.abs(dayOffset),
      daysPastEnd: 0,
      isLeapYearDay366: false,
      startDateIso,
      todayIso,
      isDefaultStart
    };
  }

  if (dayOffset <= 364) {
    return {
      status: 'active',
      scheduledDay: dayOffset + 1,
      rawDayNumber: dayOffset + 1,
      daysUntilStart: 0,
      daysPastEnd: 0,
      isLeapYearDay366: false,
      startDateIso,
      todayIso,
      isDefaultStart
    };
  }

  // Leap year Dec 31 when start date is Jan 1 of the same year (366th day of a leap year)
  const parsedStart = parseValidIsoDate(startDateIso);
  const parsedToday = parseValidIsoDate(todayIso);
  if (
    dayOffset === 365 &&
    parsedStart &&
    parsedToday &&
    parsedStart.year === parsedToday.year &&
    parsedStart.month === 1 &&
    parsedStart.day === 1
  ) {
    return {
      status: 'active',
      scheduledDay: 365,
      rawDayNumber: 366,
      daysUntilStart: 0,
      daysPastEnd: 0,
      isLeapYearDay366: true,
      startDateIso,
      todayIso,
      isDefaultStart
    };
  }

  return {
    status: 'completed_cycle',
    scheduledDay: null,
    rawDayNumber: dayOffset + 1,
    daysUntilStart: 0,
    daysPastEnd: dayOffset - 364,
    isLeapYearDay366: false,
    startDateIso,
    todayIso,
    isDefaultStart
  };
}

/**
 * Returns the YYYY-MM-DD calendar date corresponding to a given Day Number (1..365).
 */
export function getCalendarDateIsoForPlanDay(startDateIso, dayNumber, now = new Date()) {
  const effectiveStart = resolveReadingStartDateIso(startDateIso, now);
  const parsed = parseValidIsoDate(effectiveStart);
  if (!parsed) return effectiveStart;
  const clampedDay = Math.max(1, Math.min(365, Math.floor(Number(dayNumber) || 1)));
  const utcMs = Date.UTC(parsed.year, parsed.month - 1, parsed.day + (clampedDay - 1));
  const target = new Date(utcMs);
  const y = target.getUTCFullYear();
  const m = String(target.getUTCMonth() + 1).padStart(2, '0');
  const d = String(target.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formats an ISO YYYY-MM-DD date into a short human-readable label (e.g. "Jan 1, 2026" or "Dec 16").
 */
export function formatIsoDateHuman(isoDate, { includeYear = true, locale = 'en-US' } = {}) {
  const parsed = parseValidIsoDate(isoDate, { minYear: 1900, maxYear: 9999 });
  if (!parsed) return '';
  const dt = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
  try {
    return new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
      ...(includeYear ? { year: 'numeric' } : {}),
      timeZone: 'UTC'
    }).format(dt);
  } catch (_) {
    return parsed.iso;
  }
}

/**
 * Safe localStorage getter/setter helpers for the reader's custom 1st day of reading.
 */
export function loadStoredReadingStartDate() {
  if (typeof localStorage === 'undefined') return '';
  try {
    const raw = localStorage.getItem(READING_START_DATE_STORAGE_KEY) || '';
    const parsed = parseValidIsoDate(raw);
    return parsed ? parsed.iso : '';
  } catch (_) {
    return '';
  }
}

export function saveStoredReadingStartDate(isoDate, { markDirty = false } = {}) {
  if (typeof localStorage === 'undefined') return '';
  const parsed = parseValidIsoDate(isoDate);
  try {
    if (!parsed) {
      localStorage.removeItem(READING_START_DATE_STORAGE_KEY);
    } else {
      localStorage.setItem(READING_START_DATE_STORAGE_KEY, parsed.iso);
    }
    if (markDirty) {
      localStorage.setItem(READING_START_DATE_DIRTY_KEY, '1');
    }
    return parsed ? parsed.iso : '';
  } catch (_) {
    return parsed ? parsed.iso : '';
  }
}

export function isReadingStartDateDirty() {
  if (typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(READING_START_DATE_DIRTY_KEY) === '1';
  } catch (_) {
    return false;
  }
}

export function clearReadingStartDateDirty() {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(READING_START_DATE_DIRTY_KEY);
  } catch (_) {
    /* ignore */
  }
}
