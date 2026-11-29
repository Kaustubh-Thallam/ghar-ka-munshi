import { describe, expect, it } from 'vitest';
import { fixedClock } from '../../src/lib/clock.js';
import {
  daysBetween,
  getLocalTodayIso,
  isDateWithinBounds,
  isOverdue,
  isValidIsoDate,
  resolveRelativeDate,
} from '../../src/domain/dates.js';

describe('dates domain', () => {
  it('handles IST midnight boundary deterministically via fixedClock', () => {
    // 2026-11-29T18:45:00Z is 2026-11-30 00:15 IST
    const clock = fixedClock('2026-11-29T18:45:00Z');
    expect(getLocalTodayIso(clock.now(), 'Asia/Kolkata')).toBe('2026-11-30');
    expect(getLocalTodayIso(clock.now(), 'UTC')).toBe('2026-11-29');
  });

  it('resolves multilingual relative dates and day-of-month expressions', () => {
    // Sunday 2026-11-29 in IST
    const now = fixedClock('2026-11-29T10:00:00+05:30').now();

    expect(resolveRelativeDate('today', null, now)).toBe('2026-11-29');
    expect(resolveRelativeDate('aaj', null, now)).toBe('2026-11-29');
    expect(resolveRelativeDate('indru', null, now)).toBe('2026-11-29');
    expect(resolveRelativeDate('tomorrow', null, now)).toBe('2026-11-30');
    expect(resolveRelativeDate('kal', null, now)).toBe('2026-11-30');
    expect(resolveRelativeDate('naalaikku', null, now)).toBe('2026-11-30');
    expect(resolveRelativeDate('parso', null, now)).toBe('2026-12-01');
    expect(resolveRelativeDate('yesterday', null, now)).toBe('2026-11-28');
    expect(resolveRelativeDate('netru', null, now)).toBe('2026-11-28');

    // 15th is before Nov 29 -> rolls to Dec 15
    expect(resolveRelativeDate('15 tarikh', null, now)).toBe('2026-12-15');
    expect(resolveRelativeDate('15th', null, now)).toBe('2026-12-15');
    // 30th is >= Nov 29 -> stays Nov 30
    expect(resolveRelativeDate('30th', null, now)).toBe('2026-11-30');
    // 31st skips Nov (30 days) -> Dec 31
    expect(resolveRelativeDate('31st', null, now)).toBe('2026-12-31');

    // Sunday -> next monday is Nov 30, next sunday is Dec 6
    expect(resolveRelativeDate('next monday', null, now)).toBe('2026-11-30');
    expect(resolveRelativeDate('next sunday', null, now)).toBe('2026-12-06');
    expect(resolveRelativeDate('somvar', null, now)).toBe('2026-11-30');
  });

  it('validates ISO dates and +/- 2 year bounds on fallback dates', () => {
    const now = fixedClock('2026-11-29T10:00:00+05:30').now();

    expect(isValidIsoDate('2026-02-29')).toBe(false);
    expect(isValidIsoDate('2024-02-29')).toBe(true);

    expect(isDateWithinBounds('2028-11-29', now)).toBe(true);
    expect(isDateWithinBounds('2024-11-29', now)).toBe(true);
    expect(isDateWithinBounds('2029-01-01', now)).toBe(false);
    expect(isDateWithinBounds('2023-01-01', now)).toBe(false);

    expect(resolveRelativeDate('unknown expr', '2026-12-15', now)).toBe('2026-12-15');
    expect(resolveRelativeDate('unknown expr', '2035-01-01', now)).toBeNull();
  });

  it('disambiguates Hindi kal and parso/parson using bounded llmResolvedDate (+/-1 or +/-2 days)', () => {
    // 2026-11-29 in IST
    const now = fixedClock('2026-11-29T10:00:00+05:30').now();

    expect(resolveRelativeDate('kal', '2026-11-28', now)).toBe('2026-11-28');
    expect(resolveRelativeDate('कल', '2026-11-28', now)).toBe('2026-11-28');
    expect(resolveRelativeDate('kal', '2026-11-30', now)).toBe('2026-11-30');
    expect(resolveRelativeDate('kal', null, now)).toBe('2026-11-30');
    expect(resolveRelativeDate('kal', '2026-11-20', now)).toBe('2026-11-30');

    expect(resolveRelativeDate('parso', '2026-11-27', now)).toBe('2026-11-27');
    expect(resolveRelativeDate('परसों', '2026-11-27', now)).toBe('2026-11-27');
    expect(resolveRelativeDate('parson', '2026-11-27', now)).toBe('2026-11-27');
    expect(resolveRelativeDate('parso', '2026-12-01', now)).toBe('2026-12-01');
    expect(resolveRelativeDate('parson', null, now)).toBe('2026-12-01');
  });

  it('computes daysBetween and isOverdue accurately', () => {
    const now = fixedClock('2026-11-29T10:00:00+05:30').now();

    expect(daysBetween('2026-11-08', '2026-11-29')).toBe(21);
    expect(isOverdue('2026-11-28', 'due', now)).toBe(true);
    expect(isOverdue('2026-11-29', 'due', now)).toBe(false);
    expect(isOverdue('2026-11-28', 'paid', now)).toBe(false);
    expect(isOverdue('2026-11-28', 'settled', now)).toBe(false);
    expect(isOverdue('2026-11-28', 'info', now)).toBe(false);
    expect(isOverdue(null, 'due', now)).toBe(false);
  });
});
