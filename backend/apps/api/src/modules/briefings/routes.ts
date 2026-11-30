import type { FastifyPluginAsync } from 'fastify';
import type { AppDeps } from '../../lib/app-deps.js';
import { requireAuth } from '../../plugins/auth.js';
import { getBriefingService } from './service.js';

export const briefingRoutes: FastifyPluginAsync<AppDeps> = async (fastify, deps) => {
  const briefingService = getBriefingService(deps);

  fastify.get(
    '/briefings/today',
    {
      preHandler: [requireAuth],
    },
    async (request) => {
      const lang = (request.query as { lang?: string } | undefined)?.lang ?? null;
      const briefing = await briefingService.getTodayBriefing(request.ctx!, {
        preferredLanguage: lang,
      });
      return {
        data: briefing,
        meta: { requestId: request.id },
      };
    },
  );

  fastify.post(
    '/briefings/today/generate',
    {
      preHandler: [requireAuth],
    },
    async (request) => {
      const lang = (request.query as { lang?: string } | undefined)?.lang ?? null;
      const briefing = await briefingService.getTodayBriefing(request.ctx!, {
        forceRegenerate: true,
        preferredLanguage: lang,
      });
      return {
        data: briefing,
        meta: { requestId: request.id },
      };
    },
  );

  fastify.get(
    '/briefings/alerts',
    {
      preHandler: [requireAuth],
    },
    async (request) => {
      const data = await briefingService.getAlerts(request.ctx!);
      return {
        data,
        meta: { requestId: request.id },
      };
    },
  );
};
