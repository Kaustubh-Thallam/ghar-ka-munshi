import { toSarvamLangCode } from '@gkm/shared';
import type { ServerEnv } from '../../config/env.js';
import { AppError } from '../../lib/errors.js';
import type { TtsProvider, TtsSynthesizeInput, TtsSynthesizeResult } from './index.js';

const TTS_TIMEOUT_MS = 12_000;
const MAX_TTS_TEXT_LENGTH = 2500;

interface SarvamTtsResponse {
  audios?: unknown;
}

export function createSarvamTtsProvider(env: ServerEnv): TtsProvider {
  const apiKey = env.SARVAM_API_KEY;
  const model = env.SARVAM_TTS_MODEL;
  const speaker = env.SARVAM_TTS_SPEAKER;

  return {
    model,
    speaker,
    async synthesize(input: TtsSynthesizeInput): Promise<TtsSynthesizeResult> {
      if (!apiKey) {
        throw new AppError('TTS_UNAVAILABLE', 'Sarvam API key not set (SARVAM_API_KEY)');
      }
      const text = input.text.trim().slice(0, MAX_TTS_TEXT_LENGTH);
      if (text.length === 0) {
        throw new AppError('VALIDATION_ERROR', 'TTS text cannot be empty');
      }

      const url = `${env.SARVAM_BASE_URL.replace(/\/+$/, '')}/text-to-speech`;
      let response: Response;
      try {
        response = await fetch(url, {
          method: 'POST',
          headers: {
            'api-subscription-key': apiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            text,
            target_language_code: toSarvamLangCode(input.languageCode),
            speaker,
            model,
            pace: env.SARVAM_TTS_PACE,
            speech_sample_rate: 22050,
          }),
          signal: AbortSignal.timeout(TTS_TIMEOUT_MS),
        });
      } catch (err) {
        throw new AppError('TTS_UNAVAILABLE', 'Text-to-speech service unavailable', {
          cause: err,
        });
      }

      if (!response.ok) {
        const bodyText = await response.text().catch(() => '');
        throw new AppError(
          'TTS_UNAVAILABLE',
          `Text-to-speech failed with status ${response.status}`,
          { details: { status: response.status, body: bodyText.slice(0, 300) } },
        );
      }

      let data: SarvamTtsResponse;
      try {
        data = (await response.json()) as SarvamTtsResponse;
      } catch (err) {
        throw new AppError('TTS_UNAVAILABLE', 'Invalid response from TTS service', {
          cause: err,
        });
      }

      const firstAudio =
        Array.isArray(data.audios) && typeof data.audios[0] === 'string'
          ? data.audios[0]
          : null;
      if (!firstAudio) {
        throw new AppError('TTS_UNAVAILABLE', 'No audio payload returned by TTS service');
      }

      const audioBytes = Buffer.from(firstAudio, 'base64');
      if (audioBytes.length < 44) {
        throw new AppError('TTS_UNAVAILABLE', 'Malformed WAV audio returned by TTS service');
      }

      return {
        audioBytes,
        contentType: 'audio/wav',
        model,
        speaker,
      };
    },
  };
}
