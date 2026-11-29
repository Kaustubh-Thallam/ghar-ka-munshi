import { AskRequestSchema } from '@gkm/shared';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { AppDeps } from '../../lib/app-deps.js';
import { requireAuth } from '../../plugins/auth.js';
import { answerHouseholdQuestion } from './composer.js';

export const askRoutes: FastifyPluginAsync<AppDeps> = async (fastify, deps) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.post(
    '/ask',
    {
      preHandler: [requireAuth],
      schema: {
        body: AskRequestSchema,
      },
    },
    async (request) => {
      const answer = await answerHouseholdQuestion(deps, request.ctx!, request.body);
      return {
        data: answer,
        meta: { requestId: request.id },
      };
    },
  );
};
