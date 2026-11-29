import { describe, expect, it } from 'vitest';
import { MAX_AMOUNT_MINOR } from '@gkm/shared';
import {
  assertValidAmountMinor,
  formatPlainRupees,
  formatRupees,
  minorToRupees,
  requiresLargeAmountAck,
  rupeesToMinor,
} from '../../src/domain/amounts.js';

describe('amounts domain', () => {
  it('converts rupees to integer paise and enforces (0, MAX_AMOUNT_MINOR] bounds', () => {
    expect(rupeesToMinor(500)).toBe(50_000);
    expect(rupeesToMinor(19.99)).toBe(1999);
    expect(rupeesToMinor(10_000_000)).toBe(MAX_AMOUNT_MINOR);

    expect(() => rupeesToMinor(0)).toThrow();
    expect(() => rupeesToMinor(-10)).toThrow();
    expect(() => rupeesToMinor(10_000_001)).toThrow();
    expect(() => rupeesToMinor(Number.NaN)).toThrow();
    expect(() => rupeesToMinor(Number.POSITIVE_INFINITY)).toThrow();
  });

  it('validates minor amounts and converts back to rupees', () => {
    expect(assertValidAmountMinor(1)).toBe(1);
    expect(assertValidAmountMinor(MAX_AMOUNT_MINOR)).toBe(MAX_AMOUNT_MINOR);
    expect(() => assertValidAmountMinor(0)).toThrow();
    expect(() => assertValidAmountMinor(12.5)).toThrow();
    expect(() => assertValidAmountMinor(MAX_AMOUNT_MINOR + 1)).toThrow();

    expect(minorToRupees(50_000)).toBe(500);
    expect(minorToRupees(0)).toBe(0);
    expect(() => minorToRupees(-1)).toThrow();
  });

  it('flags large amounts >= 1,00,000 rupees (10,000,000 paise)', () => {
    expect(requiresLargeAmountAck(null)).toBe(false);
    expect(requiresLargeAmountAck(undefined)).toBe(false);
    expect(requiresLargeAmountAck(9_999_999)).toBe(false);
    expect(requiresLargeAmountAck(10_000_000)).toBe(true);
    expect(requiresLargeAmountAck(50_000_000)).toBe(true);
  });

  it('formats rupees using Indian grouping and plain digits', () => {
    expect(formatRupees(50_000)).toBe('₹500');
    expect(formatRupees(10_000_000)).toBe('₹1,00,000');
    expect(formatRupees(125_050)).toBe('₹1,250.50');

    expect(formatPlainRupees(50_000)).toBe('500');
    expect(formatPlainRupees(50_050)).toBe('500.50');
  });
});
