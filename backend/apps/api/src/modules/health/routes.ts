import { sql } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { AppDeps } from '../../lib/app-deps.js';

const READYZ_TIMEOUT_MS = 3_000;

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('Database readiness check timed out'));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export const healthRoutes: FastifyPluginAsync<AppDeps> = async (fastify, deps) => {
  const checkDbReady =
    deps.checkDbReady ??
    (deps.db
      ? async () => {
          await deps.db!.execute(sql`SELECT 1`);
        }
      : async () => {
          throw new Error('Database not configured');
        });

  fastify.get('/healthz', async (request) => {
    return {
      data: { status: 'ok' },
      meta: { requestId: request.id },
    };
  });

  fastify.get('/readyz', async (request, reply) => {
    try {
      await withTimeout(checkDbReady(), READYZ_TIMEOUT_MS);
      return reply.code(200).send({
        data: { status: 'ready', db: 'ok' },
        meta: { requestId: request.id },
      });
    } catch (err) {
      request.log.error({ err }, 'Readiness check failed');
      return reply.code(503).send({
        error: {
          code: 'INTERNAL',
          message: 'Database unavailable',
          requestId: request.id,
        },
      });
    }
  });
};
