import type { EntryStatus } from '@gkm/shared';
import { formatInTimeZone } from 'date-fns-tz';

const MS_PER_DAY = 86_400_000;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const WEEKDAY_MAP: Readonly<Record<string, number>> = {
  sunday: 0,
  sun: 0,
  ravivar: 0,
  ravivaar: 0,
  monday: 1,
  mon: 1,
  somvar: 1,
  somvaar: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  mangalvar: 2,
  mangalvaar: 2,
  wednesday: 3,
  wed: 3,
  budhvar: 3,
  budhvaar: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  guruvar: 4,
  guruvaar: 4,
  brihaspativar: 4,
  friday: 5,
  fri: 5,
  shukravar: 5,
  shukravaar: 5,
  saturday: 6,
  sat: 6,
  shanivar: 6,
  shanivaar: 6,
};

function parseIsoParts(isoDate: string): { year: number; month: number; day: number } {
  const [yStr, mStr, dStr] = isoDate.split('-');
  return {
    year: Number(yStr),
    month: Number(mStr),
    day: Number(dStr),
  };
}

function formatUtcParts(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseUtcMs(isoDate: string): number {
  const { year, month, day } = parseIsoParts(isoDate);
  return Date.UTC(year, month - 1, day);
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function addUtcDays(isoDate: string, days: number): string {
  const utc = new Date(parseUtcMs(isoDate) + days * MS_PER_DAY);
  return formatUtcParts(utc.getUTCFullYear(), utc.getUTCMonth() + 1, utc.getUTCDate());
}

function addUtcYearsClamped(isoDate: string, yearsDelta: number): string {
  const { year, month, day } = parseIsoParts(isoDate);
  const targetYear = year + yearsDelta;
  const maxDay = daysInMonth(targetYear, month);
  return formatUtcParts(targetYear, month, Math.min(day, maxDay));
}

export function getLocalTodayIso(now: Date, timeZone = 'Asia/Kolkata'): string {
  return formatInTimeZone(now, timeZone, 'yyyy-MM-dd');
}

export function isValidIsoDate(isoDate: string): boolean {
  if (!ISO_DATE_RE.test(isoDate)) {
    return false;
  }
  const { year, month, day } = parseIsoParts(isoDate);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

export function isDateWithinBounds(
  isoDate: string,
  now: Date,
  timeZone = 'Asia/Kolkata',
): boolean {
  if (!isValidIsoDate(isoDate)) {
    return false;
  }
  const todayIso = getLocalTodayIso(now, timeZone);
  const minIso = addUtcYearsClamped(todayIso, -2);
  const maxIso = addUtcYearsClamped(todayIso, 2);
  return isoDate >= minIso && isoDate <= maxIso;
}

export function daysBetween(fromIso: string, toIso: string): number {
  if (!isValidIsoDate(fromIso) || !isValidIsoDate(toIso)) {
    throw new RangeError('Invalid ISO date passed to daysBetween');
  }
  return Math.round((parseUtcMs(toIso) - parseUtcMs(fromIso)) / MS_PER_DAY);
}

const NON_OVERDUE_STATUSES: ReadonlySet<EntryStatus> = new Set(['paid', 'settled', 'info']);

export function isOverdue(
  dueDate: string | null,
  status: EntryStatus,
  now: Date,
  timeZone = 'Asia/Kolkata',
): boolean {
  if (!dueDate || NON_OVERDUE_STATUSES.has(status) || !isValidIsoDate(dueDate)) {
    return false;
  }
  return dueDate < getLocalTodayIso(now, timeZone);
}

const TODAY_TOKENS: ReadonlySet<string> = new Set([
  'today',
  'aaj',
  'आज',
  'indru',
  'இன்று',
  'ivala',
  'ivattu',
  'indu',
  'aaja',
  'aaje',
]);

const YESTERDAY_TOKENS: ReadonlySet<string> = new Set([
  'yesterday',
  'beeta kal',
  'kal raat',
  'netru',
  'நேற்று',
  'ninna',
  'ninne',
]);

const TOMORROW_TOKENS: ReadonlySet<string> = new Set([
  'tomorrow',
  'naalaikku',
  'நாளை',
  'repu',
  'naale',
]);

const DAY_AFTER_TOMORROW_TOKENS: ReadonlySet<string> = new Set(['day after tomorrow']);

const AMBIGUOUS_ONE_DAY_TOKENS: ReadonlySet<string> = new Set(['kal', 'कल']);

const AMBIGUOUS_TWO_DAY_TOKENS: ReadonlySet<string> = new Set([
  'parso',
  'परसों',
  'parson',
  'parason',
]);

const DAY_OF_MONTH_RE =
  /^(?:on\s+the\s+)?(\d{1,2})(?:st|nd|rd|th)?(?:\s+(?:tarikh|tareekh|तारीख|date))?$/i;

const WEEKDAY_RE = /^(?:(?:next|this)\s+)?([a-z]+)$/i;

export function resolveRelativeDate(
  dateExpression: string | null | undefined,
  llmResolvedDate: string | null | undefined,
  now: Date,
  timeZone = 'Asia/Kolkata',
): string | null {
  const todayIso = getLocalTodayIso(now, timeZone);
  const expr = dateExpression?.trim() ?? '';
  const llmDate = llmResolvedDate?.trim() ?? '';

  if (expr.length > 0) {
    const explicitIso = expr.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    if (explicitIso?.[1] && isDateWithinBounds(explicitIso[1], now, timeZone)) {
      return explicitIso[1];
    }

    const normalized = expr.toLowerCase().replace(/\s+/g, ' ');

    if (TODAY_TOKENS.has(normalized)) {
      return todayIso;
    }

    if (YESTERDAY_TOKENS.has(normalized)) {
      const resolved = addUtcDays(todayIso, -1);
      return isDateWithinBounds(resolved, now, timeZone) ? resolved : null;
    }

    if (AMBIGUOUS_ONE_DAY_TOKENS.has(normalized)) {
      const yesterdayIso = addUtcDays(todayIso, -1);
      const tomorrowIso = addUtcDays(todayIso, 1);
      if (
        llmDate.length > 0 &&
        (llmDate === yesterdayIso || llmDate === tomorrowIso) &&
        isDateWithinBounds(llmDate, now, timeZone)
      ) {
        return llmDate;
      }
      return isDateWithinBounds(tomorrowIso, now, timeZone) ? tomorrowIso : null;
    }

    if (AMBIGUOUS_TWO_DAY_TOKENS.has(normalized)) {
      const twoDaysAgoIso = addUtcDays(todayIso, -2);
      const twoDaysAheadIso = addUtcDays(todayIso, 2);
      if (
        llmDate.length > 0 &&
        (llmDate === twoDaysAgoIso || llmDate === twoDaysAheadIso) &&
        isDateWithinBounds(llmDate, now, timeZone)
      ) {
        return llmDate;
      }
      return isDateWithinBounds(twoDaysAheadIso, now, timeZone) ? twoDaysAheadIso : null;
    }

    if (DAY_AFTER_TOMORROW_TOKENS.has(normalized)) {
      const resolved = addUtcDays(todayIso, 2);
      return isDateWithinBounds(resolved, now, timeZone) ? resolved : null;
    }

    if (TOMORROW_TOKENS.has(normalized)) {
      const resolved = addUtcDays(todayIso, 1);
      return isDateWithinBounds(resolved, now, timeZone) ? resolved : null;
    }

    const domMatch = normalized.match(DAY_OF_MONTH_RE);
    if (domMatch?.[1]) {
      const targetDay = Number(domMatch[1]);
      if (targetDay >= 1 && targetDay <= 31) {
        const { year, month, day: todayDay } = parseIsoParts(todayIso);
        let candidateYear = year;
        let candidateMonth = month;
        if (targetDay < todayDay) {
          candidateMonth += 1;
          if (candidateMonth > 12) {
            candidateMonth = 1;
            candidateYear += 1;
          }
        }
        for (let i = 0; i < 12; i += 1) {
          if (targetDay <= daysInMonth(candidateYear, candidateMonth)) {
            const candidateIso = formatUtcParts(candidateYear, candidateMonth, targetDay);
            return isDateWithinBounds(candidateIso, now, timeZone) ? candidateIso : null;
          }
          candidateMonth += 1;
          if (candidateMonth > 12) {
            candidateMonth = 1;
            candidateYear += 1;
          }
        }
      }
    }

    const weekdayMatch = normalized.match(WEEKDAY_RE);
    if (weekdayMatch?.[1]) {
      const targetDow = WEEKDAY_MAP[weekdayMatch[1]];
      if (targetDow !== undefined) {
        const currentDow = new Date(parseUtcMs(todayIso)).getUTCDay();
        const delta = (targetDow - currentDow + 7) % 7 || 7;
        const resolved = addUtcDays(todayIso, delta);
        return isDateWithinBounds(resolved, now, timeZone) ? resolved : null;
      }
    }
  }

  if (llmDate.length > 0 && isDateWithinBounds(llmDate, now, timeZone)) {
    return llmDate;
  }

  return null;
}
