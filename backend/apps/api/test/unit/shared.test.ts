import { describe, expect, it } from 'vitest';
import {
  BULBUL_SUPPORTED_LANGUAGES,
  CreateHouseholdSchema,
  ERROR_CODES,
  fromSarvamLangCode,
  InviteCodeSchema,
  isBulbulSupported,
  IsoDateSchema,
  JoinHouseholdSchema,
  LlmTurnOutputSchema,
  PinSchema,
  QueryPlanSchema,
  SUPPORTED_LANGUAGES,
  toSarvamLangCode,
  UpdateEntrySchema,
  UpdateMeSchema,
  validateRequiredFieldsByType,
} from '@gkm/shared';

describe('@gkm/shared contracts', () => {
  it('defines all 23 supported languages and exact 11 bulbul:v3 TTS languages', () => {
    expect(SUPPORTED_LANGUAGES).toHaveLength(23);
    expect(BULBUL_SUPPORTED_LANGUAGES).toHaveLength(11);
    expect(ERROR_CODES).toHaveLength(19);

    const supportedBulbulCodes = [
      'en-IN',
      'hi-IN',
      'bn-IN',
      'ta-IN',
      'te-IN',
      'kn-IN',
      'ml-IN',
      'mr-IN',
      'gu-IN',
      'pa-IN',
      'or-IN',
    ];
    for (const code of supportedBulbulCodes) {
      expect(isBulbulSupported(code)).toBe(true);
    }

    const textOnlyCodes = [
      'as-IN',
      'brx-IN',
      'doi-IN',
      'ks-IN',
      'kok-IN',
      'mai-IN',
      'mni-IN',
      'ne-IN',
      'sa-IN',
      'sat-IN',
      'sd-IN',
      'ur-IN',
    ];
    for (const code of textOnlyCodes) {
      expect(isBulbulSupported(code)).toBe(false);
    }
  });

  it('maps or-IN to od-IN for Sarvam and normalizes od-IN back to or-IN', () => {
    expect(toSarvamLangCode('or-IN')).toBe('od-IN');
    expect(toSarvamLangCode('hi-IN')).toBe('hi-IN');
    expect(fromSarvamLangCode('od-IN')).toBe('or-IN');
    expect(fromSarvamLangCode('ta-IN')).toBe('ta-IN');
    expect(isBulbulSupported('od-IN')).toBe(true);
  });

  it('rejects repeated and sequential 4-digit PINs while accepting non-trivial PINs', () => {
    for (const bad of [
      '0000',
      '1111',
      '9999',
      '0123',
      '1234',
      '6789',
      '7890',
      '9876',
      '4321',
      '0987',
      '123',
      '12345',
      'abcd',
    ]) {
      expect(PinSchema.safeParse(bad).success).toBe(false);
    }
    for (const good of ['4829', '9051', '2748', '8392']) {
      expect(PinSchema.safeParse(good).success).toBe(true);
    }
  });

  it('enforces PIN when creating household or joining as admin, optional for member/viewer', () => {
    expect(
      CreateHouseholdSchema.safeParse({
        householdName: 'Sharma Family',
        displayName: 'Amma',
        pin: '4829',
      }).success,
    ).toBe(true);

    expect(
      JoinHouseholdSchema.safeParse({
        code: 'abc234',
        displayName: 'Appa',
        role: 'admin',
      }).success,
    ).toBe(false);

    const parsedMember = JoinHouseholdSchema.parse({
      code: 'abc234',
      displayName: 'Ravi',
    });
    expect(parsedMember.code).toBe('ABC234');
    expect(parsedMember.role).toBe('member');
  });

  it('validates invite codes, calendar ISO dates, and non-empty PATCH payloads', () => {
    expect(InviteCodeSchema.safeParse('a1b2c3').success).toBe(false); // 1 is excluded
    expect(InviteCodeSchema.safeParse('a0b2c3').success).toBe(false); // 0 is excluded
    expect(InviteCodeSchema.parse('  hk29mp ').toString()).toBe('HK29MP');

    expect(IsoDateSchema.safeParse('2026-02-29').success).toBe(false); // 2026 not leap year
    expect(IsoDateSchema.safeParse('2024-02-29').success).toBe(true);

    expect(UpdateMeSchema.safeParse({}).success).toBe(false);
    expect(UpdateEntrySchema.safeParse({}).success).toBe(false);
  });

  it('validates required fields by entry type including bill_due without amount', () => {
    expect(
      validateRequiredFieldsByType({
        type: 'bill_due',
        title: 'EB bill',
        contactName: null,
        amountMinor: null,
      }),
    ).toEqual([]);

    expect(
      validateRequiredFieldsByType({
        type: 'money_lent',
        title: 'Loan to Ravi',
        contactName: null,
        amountMinor: null,
      }),
    ).toEqual(['contactName', 'amountMinor']);

    expect(
      validateRequiredFieldsByType({
        type: 'money_repayment',
        title: '   ',
        contactName: 'Ravi',
        amountMinor: 50000,
      }),
    ).toEqual(['title']);
  });

  it('parses valid LlmTurnOutputSchema and QueryPlanSchema payloads', () => {
    const turn = LlmTurnOutputSchema.parse({
      intent: 'capture',
      detectedLanguage: 'hi-IN',
      items: [
        {
          type: 'money_lent',
          title: 'Ravi ko paise diye',
          contactName: 'Ravi',
          amountRupees: 500,
          direction: 'we_gave',
          dateExpression: 'aaj',
          resolvedDate: '2026-11-29',
          dateRole: 'event',
          billName: null,
          provider: null,
          doctorName: null,
          instruction: null,
          documentName: null,
          location: null,
          serviceName: null,
          notes: null,
          canonicalEnglish: 'Lent 500 rupees to Ravi today',
          keywords: ['ravi', 'money', 'lent'],
        },
      ],
      readBackInUserLanguage: 'Ravi ko 500 rupaye diye, aaj ke liye save karun?',
      targetPositions: null,
      patchAmountRupees: null,
      patchContactName: null,
      removePositions: null,
      question: null,
    });
    expect(turn.items).toHaveLength(1);

    const plan = QueryPlanSchema.parse({
      queryKind: 'money_owed_to_us',
      types: ['money_lent'],
      categories: ['money'],
      statuses: ['pending', 'partial'],
      contactName: null,
      searchTerms: ['ravi'],
      dateFrom: null,
      dateTo: null,
      includeDeleted: false,
      limit: 10,
    });
    expect(plan.queryKind).toBe('money_owed_to_us');
  });
});
