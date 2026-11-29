import { LARGE_AMOUNT_ACK_MINOR, MAX_AMOUNT_MINOR } from '@gkm/shared';
import { AppError } from '../lib/errors.js';

export function rupeesToMinor(rupees: number): number {
  if (!Number.isFinite(rupees)) {
    throw new AppError('VALIDATION_ERROR', 'Amount must be a finite number');
  }
  const minor = Math.round(rupees * 100);
  if (!Number.isSafeInteger(minor) || minor <= 0 || minor > MAX_AMOUNT_MINOR) {
    throw new AppError(
      'VALIDATION_ERROR',
      `Amount must be greater than 0 and at most ${MAX_AMOUNT_MINOR / 100} rupees`,
    );
  }
  return minor;
}

export function minorToRupees(minor: number): number {
  if (!Number.isInteger(minor) || minor < 0) {
    throw new AppError('VALIDATION_ERROR', 'Minor amount must be a non-negative integer');
  }
  return minor / 100;
}

export function assertValidAmountMinor(minor: number): number {
  if (!Number.isInteger(minor) || minor <= 0 || minor > MAX_AMOUNT_MINOR) {
    throw new AppError(
      'VALIDATION_ERROR',
      `Minor amount must be an integer between 1 and ${MAX_AMOUNT_MINOR}`,
    );
  }
  return minor;
}

export function requiresLargeAmountAck(minor: number | null | undefined): boolean {
  return typeof minor === 'number' && minor >= LARGE_AMOUNT_ACK_MINOR;
}

export function formatRupees(minor: number): string {
  const rupees = minorToRupees(minor);
  const fractionDigits = minor % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function formatPlainRupees(minor: number): string {
  const rupees = minorToRupees(minor);
  return minor % 100 === 0 ? String(rupees) : rupees.toFixed(2);
}
