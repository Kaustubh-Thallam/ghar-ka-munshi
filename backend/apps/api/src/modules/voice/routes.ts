import {
  MAX_AUDIO_BYTES,
  MAX_AUDIO_DURATION_MS,
  TextTurnBodySchema,
  VoiceTurnContextSchema,
  type VoiceTurnContext,
} from '@gkm/shared';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { AppDeps } from '../../lib/app-deps.js';
import { AppError } from '../../lib/errors.js';
import { requireWriteAccess } from '../../plugins/auth.js';
import { processVoiceTurn } from './orchestrator.js';

function isAllowedAudioMime(mimeType: string): boolean {
  const lower = mimeType.toLowerCase().split(';')[0]?.trim() ?? '';
  if (!lower) {
    return false;
  }
  return (
    lower.startsWith('audio/') ||
    lower === 'video/webm' ||
    lower === 'video/mp4' ||
    lower === 'application/ogg' ||
    lower === 'application/octet-stream'
  );
}

export const voiceRoutes: FastifyPluginAsync<AppDeps> = async (fastify, deps) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.post(
    '/voice/turns',
    {
      preHandler: [requireWriteAccess],
    },
    async (request) => {
      if (!request.isMultipart()) {
        throw new AppError('AUDIO_INVALID', 'Multipart audio upload is required');
      }

      let audioBuffer: Buffer | null = null;
      let audioMimeType = '';
      let audioFilename = 'voice.webm';
      let rawContext: string | null = null;

      for await (const part of request.parts()) {
        if (part.type === 'file') {
          if (part.fieldname === 'audio') {
            audioMimeType = part.mimetype;
            audioFilename = part.filename || 'voice.webm';
            const buf = await part.toBuffer();
            if (part.file.truncated || buf.length > MAX_AUDIO_BYTES) {
              throw new AppError('PAYLOAD_TOO_LARGE', 'Audio file exceeds 2 MB limit');
            }
            audioBuffer = buf;
          } else {
            await part.toBuffer();
          }
        } else if (part.fieldname === 'context') {
          rawContext = String(part.value ?? '');
        }
      }

      if (!audioBuffer || audioBuffer.length === 0) {
        throw new AppError('AUDIO_INVALID', 'Audio file is required');
      }
      if (!isAllowedAudioMime(audioMimeType)) {
        throw new AppError('AUDIO_INVALID', `Unsupported audio MIME type: ${audioMimeType}`);
      }

      let parsedJson: unknown = {};
      if (rawContext && rawContext.trim().length > 0) {
        try {
          parsedJson = JSON.parse(rawContext);
        } catch {
          throw new AppError('VALIDATION_ERROR', 'Invalid voice context JSON');
        }
      }

      const contextParsed = VoiceTurnContextSchema.safeParse(parsedJson);
      if (!contextParsed.success) {
        throw new AppError('VALIDATION_ERROR', 'Invalid voice context fields', {
          details: { issues: contextParsed.error.issues },
        });
      }
      const context: VoiceTurnContext = contextParsed.data;

      if (context.durationMs !== undefined && context.durationMs > MAX_AUDIO_DURATION_MS) {
        throw new AppError('AUDIO_TOO_LONG', 'Audio duration exceeds 30 second limit');
      }

      const sttResult = await deps.sttProvider.transcribe({
        buffer: audioBuffer,
        mimeType: audioMimeType,
        filename: audioFilename,
        languageHint: context.languageHint,
      });

      const result = await processVoiceTurn(deps, request.ctx!, {
        source: 'voice',
        text: sttResult.transcript,
        sttLanguageCode: sttResult.languageCode,
        context,
      });

      return {
        data: result,
        meta: { requestId: request.id },
      };
    },
  );

  app.post(
    '/voice/turns/text',
    {
      preHandler: [requireWriteAccess],
      schema: {
        body: TextTurnBodySchema,
      },
    },
    async (request) => {
      const text = request.body.text.trim();
      if (text.length < 2) {
        throw new AppError('EMPTY_TRANSCRIPT', 'Please enter at least 2 characters');
      }

      const result = await processVoiceTurn(deps, request.ctx!, {
        source: 'text',
        text,
        context: request.body.context,
      });

      return {
        data: result,
        meta: { requestId: request.id },
      };
    },
  );
};
