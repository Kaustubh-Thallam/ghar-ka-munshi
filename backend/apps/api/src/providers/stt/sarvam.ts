import { fromSarvamLangCode } from '@gkm/shared';
import type { ServerEnv } from '../../config/env.js';
import { AppError } from '../../lib/errors.js';
import type { SttProvider, SttTranscribeInput, SttTranscribeResult } from './index.js';

const STT_TIMEOUT_MS = 12_000;

interface SarvamSttResponse {
  transcript?: unknown;
  language_code?: unknown;
}

export function createSarvamSttProvider(env: ServerEnv): SttProvider {
  const apiKey = env.SARVAM_API_KEY;

  return {
    async transcribe(input: SttTranscribeInput): Promise<SttTranscribeResult> {
      if (!apiKey) {
        throw new AppError(
          'STT_UNAVAILABLE',
          'Sarvam API key not set (SARVAM_API_KEY). Add it to .env or type instead.',
        );
      }
      const form = new FormData();
      const baseMime = (input.mimeType || 'audio/webm').split(';')[0]?.trim() || 'audio/webm';
      const blob = new Blob([new Uint8Array(input.buffer)], {
        type: baseMime,
      });
      form.append('file', blob, input.filename || 'voice.webm');
      form.append('model', env.SARVAM_STT_MODEL);
      form.append('mode', env.SARVAM_STT_MODE);

      // Keep STT language auto-detected ('unknown') so saaras:v4 transcribes whatever Indian language
      // is spoken rather than forcing a single script from reply-language settings.
      form.append('language_code', 'unknown');

      const url = `${env.SARVAM_BASE_URL.replace(/\/+$/, '')}/speech-to-text`;
      let response: Response;
      try {
        response = await fetch(url, {
          method: 'POST',
          headers: {
            'api-subscription-key': apiKey,
          },
          body: form,
          signal: AbortSignal.timeout(STT_TIMEOUT_MS),
        });
      } catch (err) {
        throw new AppError('STT_UNAVAILABLE', 'Speech recognition service unavailable', {
          cause: err,
        });
      }

      if (!response.ok) {
        const bodyText = await response.text().catch(() => '');
        throw new AppError(
          'STT_UNAVAILABLE',
          `Speech recognition failed with status ${response.status}`,
          { details: { status: response.status, body: bodyText.slice(0, 300) } },
        );
      }

      let data: SarvamSttResponse;
      try {
        data = (await response.json()) as SarvamSttResponse;
      } catch (err) {
        throw new AppError('STT_UNAVAILABLE', 'Invalid response from speech recognition service', {
          cause: err,
        });
      }

      const transcript = typeof data.transcript === 'string' ? data.transcript.trim() : '';
      if (transcript.length < 2) {
        throw new AppError('EMPTY_TRANSCRIPT', 'Could not detect clear speech in audio');
      }

      const rawLang =
        typeof data.language_code === 'string' && data.language_code.trim().length > 0
          ? data.language_code.trim()
          : 'unknown';

      return {
        transcript,
        languageCode: rawLang === 'unknown' ? 'unknown' : fromSarvamLangCode(rawLang),
      };
    },
  };
}
