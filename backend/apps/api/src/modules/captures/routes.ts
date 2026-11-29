import {
  CaptureIdParamsSchema,
  ConfirmCaptureSchema,
  PatchCaptureSchema,
} from '@gkm/shared';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { AppDeps } from '../../lib/app-deps.js';
import { requireWriteAccess } from '../../plugins/auth.js';
import { cancelCapture, confirmCapture, patchCapture } from './service.js';

export const captureRoutes: FastifyPluginAsync<AppDeps> = async (fastify, deps) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.patch(
    '/captures/:id',
    {
      preHandler: [requireWriteAccess],
      schema: {
        params: CaptureIdParamsSchema,
        body: PatchCaptureSchema,
      },
    },
    async (request) => {
      const capture = await patchCapture(
        deps,
        request.ctx!,
        request.params.id,
        request.body,
      );
      return {
        data: capture,
        meta: { requestId: request.id },
      };
    },
  );

  app.post(
    '/captures/:id/confirm',
    {
      preHandler: [requireWriteAccess],
      schema: {
        params: CaptureIdParamsSchema,
      },
    },
    async (request, reply) => {
      const body = ConfirmCaptureSchema.parse(request.body ?? {});
      const result = await confirmCapture(
        deps,
        request.ctx!,
        request.params.id,
        body,
      );
      return reply.code(201).send({
        data: result,
        meta: { requestId: request.id },
      });
    },
  );

  app.post(
    '/captures/:id/cancel',
    {
      preHandler: [requireWriteAccess],
      schema: {
        params: CaptureIdParamsSchema,
      },
    },
    async (request) => {
      const { captureId } = await cancelCapture(
        deps,
        request.ctx!,
        request.params.id,
      );
      return {
        data: { captureId },
        meta: { requestId: request.id },
      };
    },
  );
};
