import { TtsAudioParamsSchema, TtsAudioQuerySchema } from '@gkm/shared';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { AppDeps } from '../../lib/app-deps.js';
import { requireDb } from '../households/service.js';
import { fetchOrSynthesizeTtsAudio, verifyTtsSignature } from './service.js';

export const ttsRoutes: FastifyPluginAsync<AppDeps> = async (fastify, deps) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();
  const ttsProvider = deps.ttsProvider;

  app.get(
    '/tts/:ttsId/audio',
    {
      schema: {
        params: TtsAudioParamsSchema,
        querystring: TtsAudioQuerySchema,
      },
    },
    async (request, reply) => {
      verifyTtsSignature({
        ttsId: request.params.ttsId,
        exp: request.query.exp,
        sig: request.query.sig,
        signingSecret: deps.env.TTS_URL_SIGNING_SECRET,
        now: deps.clock.now(),
      });

      const db = requireDb(deps.db);
      const { contentType, audioBytes } = await fetchOrSynthesizeTtsAudio({
        db,
        ttsProvider,
        ttsId: request.params.ttsId,
        now: deps.clock.now(),
      });

      return reply
        .code(200)
        .header('Content-Type', contentType)
        .header('Cache-Control', 'private, max-age=86400')
        .send(audioBytes);
    },
  );
};
