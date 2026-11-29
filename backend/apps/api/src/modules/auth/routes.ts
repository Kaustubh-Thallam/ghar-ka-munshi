import { LoginSchema, UpdateMeSchema } from '@gkm/shared';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { AppDeps } from '../../lib/app-deps.js';
import { AppError } from '../../lib/errors.js';
import { requireAuth } from '../../plugins/auth.js';
import { getMe, loginMember, requireDb, updateMe } from './service.js';

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_PER_MEMBER = 5;
const LOGIN_MAX_PER_IP = 20;

interface RateLimitBucket {
  count: number;
  resetAtMs: number;
}

export const authRoutes: FastifyPluginAsync<AppDeps> = async (fastify, deps) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();
  // Instance-scoped memberId limiter so independent buildApp() test instances never share state.
  // ponytail: in-memory fixed window per process; move to shared store if horizontally scaled.
  const memberBuckets = new Map<string, RateLimitBucket>();

  function checkMemberLoginRateLimit(memberId: string): void {
    const nowMs = deps.clock.now().getTime();
    if (memberBuckets.size > 1000) {
      for (const [key, bucket] of memberBuckets) {
        if (nowMs >= bucket.resetAtMs) {
          memberBuckets.delete(key);
        }
      }
    }
    const existing = memberBuckets.get(memberId);
    if (!existing || nowMs >= existing.resetAtMs) {
      memberBuckets.set(memberId, { count: 1, resetAtMs: nowMs + LOGIN_WINDOW_MS });
      return;
    }
    if (existing.count >= LOGIN_MAX_PER_MEMBER) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAtMs - nowMs) / 1000));
      throw new AppError(
        'RATE_LIMITED',
        'Too many login attempts for this member. Please try again later.',
        {
          headers: {
            'Retry-After': String(retryAfterSec),
          },
        },
      );
    }
    existing.count += 1;
  }

  app.post(
    '/auth/login',
    {
      config: {
        rateLimit: {
          max: LOGIN_MAX_PER_IP,
          timeWindow: LOGIN_WINDOW_MS,
          keyGenerator: (request) => request.ip,
        },
      },
      schema: {
        body: LoginSchema,
      },
    },
    async (request, reply) => {
      checkMemberLoginRateLimit(request.body.memberId);

      const db = requireDb(deps.db);
      const session = await loginMember(db, request.body);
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

  app.post('/auth/logout', async (_request, reply) => {
    fastify.auth.clearSessionCookie(reply);
    return reply.code(204).send();
  });

  app.get(
    '/me',
    {
      preHandler: [requireAuth],
    },
    async (request) => {
      const db = requireDb(deps.db);
      const result = await getMe(db, request.ctx!);
      return {
        data: result,
        meta: { requestId: request.id },
      };
    },
  );

  app.patch(
    '/me',
    {
      preHandler: [requireAuth],
      schema: {
        body: UpdateMeSchema,
      },
    },
    async (request) => {
      const db = requireDb(deps.db);
      const member = await updateMe(db, request.ctx!, request.body);
      return {
        data: member,
        meta: { requestId: request.id },
      };
    },
  );
};
