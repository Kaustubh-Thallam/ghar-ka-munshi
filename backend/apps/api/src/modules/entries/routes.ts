import {
  EntryCreateInputSchema,
  EntryIdParamsSchema,
  ListEntriesQuerySchema,
  UpdateEntrySchema,
} from '@gkm/shared';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { AppDeps } from '../../lib/app-deps.js';
import { requireAuth, requireWriteAccess } from '../../plugins/auth.js';
import { requireDb } from '../households/service.js';
import {
  createManualEntry,
  getEntriesSummary,
  listEntries,
  restoreEntry,
  softDeleteEntry,
  undoLastEntryBatch,
  updateEntry,
} from './service.js';

export const entriesRoutes: FastifyPluginAsync<AppDeps> = async (fastify, deps) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/entries',
    {
      preHandler: [requireAuth],
      schema: {
        querystring: ListEntriesQuerySchema,
      },
    },
    async (request) => {
      const db = requireDb(deps.db);
      const { entries, nextCursor } = await listEntries(
        db,
        request.ctx!,
        request.query,
        deps.clock.now(),
      );
      return {
        data: entries,
        meta: {
          nextCursor,
          requestId: request.id,
        },
      };
    },
  );

  app.get(
    '/entries/summary',
    {
      preHandler: [requireAuth],
    },
    async (request) => {
      const db = requireDb(deps.db);
      const summary = await getEntriesSummary(
        db,
        request.ctx!,
        deps.clock.now(),
      );
      return {
        data: summary,
        meta: { requestId: request.id },
      };
    },
  );

  app.post(
    '/entries',
    {
      preHandler: [requireWriteAccess],
      schema: {
        body: EntryCreateInputSchema,
      },
    },
    async (request, reply) => {
      const db = requireDb(deps.db);
      const entry = await createManualEntry(
        db,
        deps.events,
        request.ctx!,
        request.body,
        deps.clock.now(),
      );
      return reply.code(201).send({
        data: entry,
        meta: { requestId: request.id },
      });
    },
  );

  app.patch(
    '/entries/:id',
    {
      preHandler: [requireWriteAccess],
      schema: {
        params: EntryIdParamsSchema,
        body: UpdateEntrySchema,
      },
    },
    async (request) => {
      const db = requireDb(deps.db);
      const entry = await updateEntry(
        db,
        deps.events,
        request.ctx!,
        request.params.id,
        request.body,
        deps.clock.now(),
      );
      return {
        data: entry,
        meta: { requestId: request.id },
      };
    },
  );

  app.delete(
    '/entries/:id',
    {
      preHandler: [requireWriteAccess],
      schema: {
        params: EntryIdParamsSchema,
      },
    },
    async (request) => {
      const db = requireDb(deps.db);
      const result = await softDeleteEntry(
        db,
        deps.events,
        request.ctx!,
        request.params.id,
        deps.clock.now(),
      );
      return {
        data: result,
        meta: { requestId: request.id },
      };
    },
  );

  app.post(
    '/entries/:id/restore',
    {
      preHandler: [requireWriteAccess],
      schema: {
        params: EntryIdParamsSchema,
      },
    },
    async (request) => {
      const db = requireDb(deps.db);
      const entry = await restoreEntry(
        db,
        deps.events,
        request.ctx!,
        request.params.id,
        deps.clock.now(),
      );
      return {
        data: entry,
        meta: { requestId: request.id },
      };
    },
  );

  app.post(
    '/entries/undo-last',
    {
      preHandler: [requireWriteAccess],
    },
    async (request) => {
      const db = requireDb(deps.db);
      const undone = await undoLastEntryBatch(
        db,
        deps.events,
        request.ctx!,
        deps.clock.now(),
      );
      return {
        data: { entries: undone },
        meta: { requestId: request.id },
      };
    },
  );
};
