import { fromSarvamLangCode } from '@gkm/shared';
import { AppError } from '../../lib/errors.js';
import type { SttProvider, SttTranscribeInput, SttTranscribeResult } from './index.js';

const FAKE_MARKER_RE = /__FAKE_TRANSCRIPT__:([^:\r\n]+):([^\r\n]+)/;

export function createFakeSttProvider(): SttProvider {
  return {
    async transcribe(input: SttTranscribeInput): Promise<SttTranscribeResult> {
      if (input.buffer.length < 8) {
        throw new AppError('EMPTY_TRANSCRIPT', 'Could not detect clear speech in audio');
      }

      const asUtf8 = input.buffer.toString('utf8');
      const marker = asUtf8.match(FAKE_MARKER_RE);
      if (marker?.[1] && marker[2]) {
        const transcript = marker[2].trim();
        if (transcript.length < 2) {
          throw new AppError('EMPTY_TRANSCRIPT', 'Could not detect clear speech in audio');
        }
        const rawLang = marker[1].trim();
        return {
          transcript,
          languageCode: rawLang === 'unknown' ? 'unknown' : fromSarvamLangCode(rawLang),
        };
      }

      const lowerName = input.filename.toLowerCase();
      if (lowerName.includes('empty') || lowerName.includes('silence')) {
        throw new AppError('EMPTY_TRANSCRIPT', 'Could not detect clear speech in audio');
      }
      if (lowerName.includes('tamil') || lowerName.includes('tanglish')) {
        return {
          transcript: 'Innikku gas book pannen, Suresh ku 1200 rupai koduthen',
          languageCode: 'ta-IN',
        };
      }
      if (lowerName.includes('confirm')) {
        return {
          transcript: 'Haan, save kar do',
          languageCode: 'hi-IN',
        };
      }
      if (lowerName.includes('ask')) {
        return {
          transcript: 'Who owes us money?',
          languageCode: 'en-IN',
        };
      }

      const hint =
        input.languageHint && input.languageHint !== 'auto'
          ? fromSarvamLangCode(input.languageHint)
          : 'hi-IN';

      return {
        transcript: 'Aaj gas book kiya, Ravi ko 500 rupaye diye, aur EB bill 15 tarikh ko hai.',
        languageCode: hint,
      };
    },
  };
}
