import { describe, expect, it } from 'vitest';
import {
  extractNormalizedNumbers,
  normalizeIndicNumerals,
  verifyAskGrounding,
  verifyReadBackText,
} from '../../src/domain/guardrails.js';

describe('guardrails domain', () => {
  it('normalizes all 9 Indic numeral blocks to ASCII digits', () => {
    const sample =
      'Devanagari ०१२३४५६७८९ ' +
      'Bengali ০১২৩৪৫৬৭৮৯ ' +
      'Gurmukhi ੦੧੨੩੪੫੬੭੮੯ ' +
      'Gujarati ૦૧૨૩૪૫૬૭૮૯ ' +
      'Odia ୦୧୨୩୪୫୬୭୮୯ ' +
      'Tamil ௦௧௨௩௪௫௬௭௮௯ ' +
      'Telugu ౦౧౨౩౪౫౬౭౮౯ ' +
      'Kannada ೦೧೨೩೪೫೬೭೮೯ ' +
      'Malayalam ൦൧൨൩൪൫൬൭൮൯';

    const normalized = normalizeIndicNumerals(sample);
    const digitGroups = normalized.match(/\d+/g);
    expect(digitGroups).toEqual(Array(9).fill('0123456789'));
  });

  it('accepts read-back text with matching ASCII, Indic, Indian-grouped amounts and dates', () => {
    const items = [
      {
        type: 'gas_booked' as const,
        title: 'Gas booked',
        contactName: null,
        amountMinor: null,
        eventDate: '2026-11-29',
        dueDate: null,
      },
      {
        type: 'money_lent' as const,
        title: 'Lent to Ravi',
        contactName: 'Ravi',
        amountMinor: 50_000,
        eventDate: '2026-11-29',
        dueDate: null,
      },
      {
        type: 'bill_due' as const,
        title: 'EB bill',
        contactName: null,
        amountMinor: null,
        eventDate: null,
        dueDate: '2026-12-15',
      },
    ];

    const asciiPass = verifyReadBackText({
      readBackInUserLanguage: 'Aaj gas book, Ravi ko 500 rupaye, aur EB bill 15 tarikh. Save karun?',
      items,
    });
    expect(asciiPass.grounded).toBe(true);

    const indicPass = verifyReadBackText({
      readBackInUserLanguage: 'रवि को ५०० रुपये दिए और १५ तारीख को बिल है। सेव करूं?',
      items,
    });
    expect(indicPass.grounded).toBe(true);

    const indianCommaPass = verifyReadBackText({
      readBackInUserLanguage: 'Ravi ko 1,00,000 rupaye diye. Save karun?',
      items: [
        {
          type: 'money_lent',
          title: 'Loan to Ravi',
          contactName: 'Ravi',
          amountMinor: 10_000_000,
          eventDate: '2026-11-29',
          dueDate: null,
        },
      ],
    });
    expect(indianCommaPass.grounded).toBe(true);
  });

  it('falls back cleanly when read-back omits a money amount, adds an ungrounded number, or is null', () => {
    const items = [
      {
        type: 'money_lent' as const,
        title: 'Loan to Ravi',
        contactName: 'Ravi',
        amountMinor: 50_000,
        eventDate: '2026-11-29',
        dueDate: null,
      },
    ];

    const missingAmount = verifyReadBackText({
      readBackInUserLanguage: 'Ravi ko paise diye. Save karun?',
      items,
    });
    expect(missingAmount.grounded).toBe(false);
    expect(missingAmount.text).toContain('500 rupees');

    const extraNumber = verifyReadBackText({
      readBackInUserLanguage: 'Ravi ko 500 aur 999 rupaye diye.',
      items,
    });
    expect(extraNumber.grounded).toBe(false);
    expect(extraNumber.text).not.toContain('999');

    const empty = verifyReadBackText({
      readBackInUserLanguage: '   ',
      items,
    });
    expect(empty.grounded).toBe(false);
    expect(empty.text).toContain('500 rupees');
  });

  it('verifies Ask grounding for valid citations, individual figures, and multi-row totals', () => {
    const rows = [
      {
        id: 'e-1',
        title: 'Loan to Ravi',
        contactName: 'Ravi',
        amountMinor: 50_000,
        outstandingMinor: 50_000,
        eventDate: '2026-11-20',
        dueDate: null,
      },
      {
        id: 'e-2',
        title: 'Second loan to Ravi',
        contactName: 'Ravi',
        amountMinor: 30_000,
        outstandingMinor: 30_000,
        eventDate: '2026-11-25',
        dueDate: null,
      },
    ];

    const validTotal = verifyAskGrounding({
      answerText: 'Ravi owes 800 rupees total across 2 entries (500 and 300).',
      citedEntryIds: ['e-1', 'e-2'],
      retrievedEntries: rows,
    });
    expect(validTotal.grounded).toBe(true);
    expect(validTotal.citedEntryIds).toEqual(['e-1', 'e-2']);

    const badCitation = verifyAskGrounding({
      answerText: 'Ravi owes 500 rupees.',
      citedEntryIds: ['e-999'],
      retrievedEntries: rows,
    });
    expect(badCitation.grounded).toBe(false);
    expect(badCitation.citedEntryIds).toEqual(['e-1', 'e-2']);

    const ungroundedNumber = verifyAskGrounding({
      answerText: 'Ravi owes 1200 rupees.',
      citedEntryIds: ['e-1'],
      retrievedEntries: rows,
    });
    expect(ungroundedNumber.grounded).toBe(false);
    expect(ungroundedNumber.answerText).not.toContain('1200');

    const emptyRowsFabrication = verifyAskGrounding({
      answerText: 'Ravi owes 500 rupees.',
      citedEntryIds: [],
      retrievedEntries: [],
    });
    expect(emptyRowsFabrication.grounded).toBe(false);
    expect(emptyRowsFabrication.citedEntryIds).toEqual([]);

    const emptyRowsHonest = verifyAskGrounding({
      answerText: 'I did not find any pending loans.',
      citedEntryIds: [],
      retrievedEntries: [],
    });
    expect(emptyRowsHonest.grounded).toBe(true);

    const emptyRowsZeroCount = verifyAskGrounding({
      answerText: 'I found 0 matching records.',
      citedEntryIds: [],
      retrievedEntries: [],
    });
    expect(emptyRowsZeroCount.grounded).toBe(true);
    expect(emptyRowsZeroCount.answerText).toBe('I found 0 matching records.');

    const missingCitationsWhenRowsExist = verifyAskGrounding({
      answerText: 'Ravi owes 300 rupees.',
      citedEntryIds: [],
      retrievedEntries: rows,
    });
    expect(missingCitationsWhenRowsExist.grounded).toBe(false);
    expect(missingCitationsWhenRowsExist.citedEntryIds).toEqual(['e-1', 'e-2']);

    const emptyCitationsNoNumbersHonest = verifyAskGrounding({
      answerText: 'No one currently owes pending money in your household.',
      citedEntryIds: [],
      retrievedEntries: rows,
    });
    expect(emptyCitationsNoNumbersHonest.grounded).toBe(true);
    expect(emptyCitationsNoNumbersHonest.citedEntryIds).toEqual([]);
    expect(emptyCitationsNoNumbersHonest.answerText).toBe(
      'No one currently owes pending money in your household.',
    );
  });

  it('handles leading-dot decimals, negative signs, ISO dates, empty items, and count/date collisions in read-back', () => {
    expect(extractNormalizedNumbers('Paid .50 rupees')).toEqual([0.5]);
    expect(extractNormalizedNumbers('Ravi -500 rupees')).toEqual([-500]);
    expect(extractNormalizedNumbers('Due 2026-12-15 for 500')).toEqual([2026, 12, 15, 500]);

    const itemCountCollision = verifyReadBackText({
      readBackInUserLanguage: '2 items: Ravi 500 rupees, tea.',
      items: [
        {
          type: 'money_lent',
          title: 'Ravi',
          contactName: 'Ravi',
          amountMinor: 50_000,
          eventDate: '2026-11-29',
          dueDate: null,
        },
        {
          type: 'money_lent',
          title: 'Tea',
          contactName: 'Chaiwala',
          amountMinor: 200,
          eventDate: '2026-11-29',
          dueDate: null,
        },
      ],
    });
    expect(itemCountCollision.grounded).toBe(false);
    expect(itemCountCollision.text).toContain('2 rupees');

    const dateCollision = verifyReadBackText({
      readBackInUserLanguage: '1 item: EB bill due 15 December 2026',
      items: [
        {
          type: 'bill_due',
          title: 'EB bill',
          contactName: null,
          amountMinor: 1_500,
          eventDate: null,
          dueDate: '2026-12-15',
        },
      ],
    });
    expect(dateCollision.grounded).toBe(false);
    expect(dateCollision.text).toContain('15 rupees');

    const leadingDotPass = verifyReadBackText({
      readBackInUserLanguage: 'Paid .50 rupees for Chai',
      items: [
        {
          type: 'general_note',
          title: 'Chai',
          contactName: null,
          amountMinor: 50,
          eventDate: null,
          dueDate: null,
        },
      ],
    });
    expect(leadingDotPass.grounded).toBe(true);

    const tarikhCollision = verifyReadBackText({
      readBackInUserLanguage: 'EB bill 15 tarikh',
      items: [
        {
          type: 'bill_due',
          title: 'EB bill',
          contactName: null,
          amountMinor: 1_500,
          eventDate: null,
          dueDate: '2026-12-15',
        },
      ],
    });
    expect(tarikhCollision.grounded).toBe(false);

    const negativeAmount = verifyReadBackText({
      readBackInUserLanguage: 'Ravi -500 rupees',
      items: [
        {
          type: 'money_lent',
          title: 'Loan to Ravi',
          contactName: 'Ravi',
          amountMinor: 50_000,
          eventDate: '2026-11-29',
          dueDate: null,
        },
      ],
    });
    expect(negativeAmount.grounded).toBe(false);

    const emptyItems = verifyReadBackText({
      readBackInUserLanguage: 'Okay saved!',
      items: [],
    });
    expect(emptyItems.grounded).toBe(false);
    expect(emptyItems.text).toBe('I did not find any items to save.');
  });
});
