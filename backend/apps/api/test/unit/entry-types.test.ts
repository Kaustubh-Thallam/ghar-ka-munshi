import { describe, expect, it } from 'vitest';
import { ENTRY_TYPES } from '@gkm/shared';
import {
  buildSearchText,
  defaultStatusForEntryType,
  entryTypeToCategory,
  normalizeContactKey,
} from '../../src/domain/entry-types.js';

describe('entry-types domain', () => {
  it('maps all 11 entry types to categories and default statuses', () => {
    expect(ENTRY_TYPES).toHaveLength(11);

    expect(entryTypeToCategory('gas_booked')).toBe('supplies');
    expect(entryTypeToCategory('gas_delivered')).toBe('supplies');
    expect(entryTypeToCategory('money_lent')).toBe('money');
    expect(entryTypeToCategory('money_borrowed')).toBe('money');
    expect(entryTypeToCategory('money_repayment')).toBe('money');
    expect(entryTypeToCategory('bill_due')).toBe('bills');
    expect(entryTypeToCategory('bill_paid')).toBe('bills');
    expect(entryTypeToCategory('health_note')).toBe('health');
    expect(entryTypeToCategory('document_location')).toBe('documents');
    expect(entryTypeToCategory('service_visit')).toBe('home_services');
    expect(entryTypeToCategory('general_note')).toBe('general');

    expect(defaultStatusForEntryType('gas_booked')).toBe('pending');
    expect(defaultStatusForEntryType('gas_delivered')).toBe('settled');
    expect(defaultStatusForEntryType('money_lent')).toBe('pending');
    expect(defaultStatusForEntryType('money_borrowed')).toBe('pending');
    expect(defaultStatusForEntryType('money_repayment')).toBe('settled');
    expect(defaultStatusForEntryType('bill_due')).toBe('due');
    expect(defaultStatusForEntryType('bill_paid')).toBe('paid');
    expect(defaultStatusForEntryType('health_note')).toBe('info');
    expect(defaultStatusForEntryType('document_location')).toBe('info');
    expect(defaultStatusForEntryType('service_visit')).toBe('info');
    expect(defaultStatusForEntryType('general_note')).toBe('info');
  });

  it('normalizes contact names by stripping honorifics and punctuation', () => {
    expect(normalizeContactKey('Ravi Ji')).toBe('ravi');
    expect(normalizeContactKey('Mr. Suresh Kumar')).toBe('suresh kumar');
    expect(normalizeContactKey('Dr. Meenakshi Madam')).toBe('meenakshi');
    expect(normalizeContactKey('Ramesh Anna')).toBe('ramesh');
    expect(normalizeContactKey('Lakshmi Akka')).toBe('lakshmi');
    expect(normalizeContactKey("Ma'am Priya")).toBe('priya');
    expect(normalizeContactKey('Ma’am Priya')).toBe('priya');
    expect(normalizeContactKey('Uncle')).toBeNull();
    expect(normalizeContactKey('   ')).toBeNull();
    expect(normalizeContactKey(null)).toBeNull();
  });

  it('builds normalized search text from fields, keywords, and scalar attributes', () => {
    const text = buildSearchText({
      title: '  EB   bill  ',
      contactName: 'TNEB',
      notes: 'Due on 15th',
      canonicalEnglish: 'Electricity bill due',
      keywords: ['electricity', 'eb'],
      attributes: { billName: 'EB', monthNumber: 12, nested: { ignore: true } },
    });
    expect(text).toBe('EB bill TNEB Due on 15th Electricity bill due electricity eb EB 12');
  });
});
