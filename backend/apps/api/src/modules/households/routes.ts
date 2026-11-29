import {
  CreateHouseholdSchema,
  InviteCodeParamsSchema,
  JoinHouseholdSchema,
  LookupHouseholdQuerySchema,
} from '@gkm/shared';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { AppDeps } from '../../lib/app-deps.js';
import {
  createHousehold,
  getInvitePreview,
  joinHousehold,
  lookupHousehold,
  requireDb,
} from './service.js';

export const householdRoutes: FastifyPluginAsync<AppDeps> = async (fastify, deps) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.post(
    '/households',
    {
      schema: {
        body: CreateHouseholdSchema,
      },
    },
    async (request, reply) => {
      const db = requireDb(deps.db);
      const session = await createHousehold(
        db,
        request.body,
        deps.env.DEFAULT_TIMEZONE,
      );
      const token = await fastify.auth.signToken({
        memberId: session.member.id,
        householdId: session.household.id,
        role: session.member.role,
      });
      fastify.auth.setSessionCookie(reply, token);

      return reply.code(201).send({
        data: { ...session, token },
        meta: { requestId: request.id },
      });
    },
  );

  app.get(
    '/invites/:code/preview',
    {
      schema: {
        params: InviteCodeParamsSchema,
      },
    },
    async (request) => {
      const db = requireDb(deps.db);
      const preview = await getInvitePreview(db, request.params.code);
      return {
        data: preview,
        meta: { requestId: request.id },
      };
    },
  );

  app.post(
    '/households/join',
    {
      schema: {
        body: JoinHouseholdSchema,
      },
    },
    async (request, reply) => {
      const db = requireDb(deps.db);
      const session = await joinHousehold(db, request.body);
      const token = await fastify.auth.signToken({
        memberId: session.member.id,
        householdId: session.household.id,
        role: session.member.role,
      });
      fastify.auth.setSessionCookie(reply, token);

      return reply.code(200).send({
        data: { ...session, token },
        meta: { requestId: request.id },
      });
    },
  );

  app.get(
    '/households/lookup',
    {
      schema: {
        querystring: LookupHouseholdQuerySchema,
      },
    },
    async (request) => {
      const db = requireDb(deps.db);
      const result = await lookupHousehold(db, request.query.code);
      return {
        data: result,
        meta: { requestId: request.id },
      };
    },
  );
};
