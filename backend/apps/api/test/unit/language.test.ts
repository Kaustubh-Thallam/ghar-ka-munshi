import { describe, expect, it } from 'vitest';
import {
  isPredominantlyLatin,
  resolveReplyLanguage,
  toSarvamLangCode,
} from '../../src/domain/language.js';

describe('language domain', () => {
  it('prefers explicit member replyLanguage over STT and LLM detection', () => {
    expect(
      resolveReplyLanguage({
        memberReplyLanguage: 'ta-IN',
        sttLanguageCode: 'hi-IN',
        llmDetectedLanguage: 'en-IN',
        transcript: 'Aaj gas book kiya',
      }),
    ).toBe('ta-IN');

    expect(
      resolveReplyLanguage({
        memberReplyLanguage: 'od-IN',
        sttLanguageCode: 'hi-IN',
      }),
    ).toBe('or-IN');
  });

  it('uses STT language when member preference is auto and transcript matches script', () => {
    expect(
      resolveReplyLanguage({
        memberReplyLanguage: 'auto',
        sttLanguageCode: 'hi-IN',
        llmDetectedLanguage: 'hi-IN',
        transcript: 'आज गैस बुक किया',
      }),
    ).toBe('hi-IN');

    expect(
      resolveReplyLanguage({
        memberReplyLanguage: 'auto',
        sttLanguageCode: 'od-IN',
        llmDetectedLanguage: 'or-IN',
        transcript: 'ଆଜି ଗ୍ୟାସ୍ ବୁକ୍ କଲି',
      }),
    ).toBe('or-IN');
  });

  it('falls back to LLM detected language when STT is unknown/null or transcript is romanized Indic', () => {
    expect(
      resolveReplyLanguage({
        memberReplyLanguage: 'auto',
        sttLanguageCode: 'unknown',
        llmDetectedLanguage: 'ta-IN',
        transcript: 'Naalaikku current bill kattanum',
      }),
    ).toBe('ta-IN');

    expect(
      resolveReplyLanguage({
        memberReplyLanguage: 'auto',
        sttLanguageCode: 'en-IN',
        llmDetectedLanguage: 'hi-IN',
        transcript: 'Aaj gas book kiya aur Ravi ko 500 diye',
      }),
    ).toBe('hi-IN');

    expect(
      resolveReplyLanguage({
        memberReplyLanguage: 'auto',
        sttLanguageCode: null,
        llmDetectedLanguage: null,
        transcript: 'Paid internet bill',
      }),
    ).toBe('en-IN');

    expect(
      resolveReplyLanguage({
        memberReplyLanguage: 'auto',
        sttLanguageCode: null,
        llmDetectedLanguage: null,
        transcript: 'नमस्ते, क्या आप हिंदी समझते हैं?',
      }),
    ).toBe('hi-IN');

    expect(
      resolveReplyLanguage({
        memberReplyLanguage: 'auto',
        sttLanguageCode: null,
        llmDetectedLanguage: null,
        transcript: 'చెప్పింది నీకు అర్థం అవుతుందా?',
      }),
    ).toBe('te-IN');
  });

  it('detects predominantly Latin transcripts and re-exports Sarvam code mapping', () => {
    expect(isPredominantlyLatin('Aaj gas book kiya')).toBe(true);
    expect(isPredominantlyLatin('आज गैस बुक किया')).toBe(false);
    expect(toSarvamLangCode('or-IN')).toBe('od-IN');
  });
});
