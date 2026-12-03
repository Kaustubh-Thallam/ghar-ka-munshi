import { existsSync } from 'node:fs';
import path from 'node:path';
import fastifyCompress from '@fastify/compress';
import fastifyCookie from '@fastify/cookie';
import fastifyCors from '@fastify/cors';
import fastifyHelmet from '@fastify/helmet';
import fastifyMultipart from '@fastify/multipart';
import fastifyRateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import fastifySwagger from '@fastify/swagger';
import { MAX_AUDIO_BYTES } from '@gkm/shared';
import Fastify, { type FastifyBaseLogger, type FastifyServerOptions } from 'fastify';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { v7 as uuidv7 } from 'uuid';
import { parseEnv, type ServerEnv } from './config/env.js';
import type { DbClient } from './db/client.js';
import type { AppDeps } from './lib/app-deps.js';
import { systemClock, type Clock } from './lib/clock.js';
import { AppError } from './lib/errors.js';
import { createAppEventBus, type AppEventBus } from './lib/events.js';
import { askRoutes } from './modules/ask/routes.js';
import { authRoutes } from './modules/auth/routes.js';
import { briefingRoutes } from './modules/briefings/routes.js';
import { captureRoutes } from './modules/captures/routes.js';
import { entriesRoutes } from './modules/entries/routes.js';
import { healthRoutes } from './modules/health/routes.js';
import { householdRoutes } from './modules/households/routes.js';
import { ttsRoutes } from './modules/tts/routes.js';
import { voiceRoutes } from './modules/voice/routes.js';
import { createLlmProvider, type LlmProvider } from './providers/llm/index.js';
import { createSttProvider, type SttProvider } from './providers/stt/index.js';
import { createTtsProvider, type TtsProvider } from './providers/tts/index.js';
import {
  authPlugin,
  createDbActiveMemberVerifier,
  type ActiveMemberVerifier,
} from './plugins/auth.js';
import { createErrorHandler, sendNotFoundError } from './plugins/error-handler.js';

export type { AppDeps } from './lib/app-deps.js';

export interface BuildAppOptions {
  env?: ServerEnv;
  db?: DbClient | null;
  events?: AppEventBus;
  clock?: Clock;
  sttProvider?: SttProvider;
  llmProvider?: LlmProvider;
  ttsProvider?: TtsProvider;
  logger?: FastifyServerOptions['logger'] | FastifyBaseLogger;
  webDistDir?: string;
  checkDbReady?: () => Promise<void>;
  verifyActiveMember?: ActiveMemberVerifier;
}

export async function buildApp(opts: BuildAppOptions = {}) {
  const env = opts.env ?? parseEnv();
  const db = opts.db ?? null;
  const events = opts.events ?? createAppEventBus();
  const clock = opts.clock ?? systemClock;
  const isProduction = env.NODE_ENV === 'production';
  const webOrigin = new URL(env.WEB_ORIGIN).origin;
  const publicApiUrl = new URL(env.PUBLIC_API_URL);
  const crossSiteCookies = isProduction && webOrigin !== publicApiUrl.origin;
  const secureCookies = (isProduction && publicApiUrl.protocol === 'https:') || crossSiteCookies;

  const defaultLogger: FastifyServerOptions['logger'] =
    env.NODE_ENV === 'test'
      ? false
      : {
          redact: ['req.headers.authorization', 'req.headers.cookie'],
        };

  const app = Fastify({
    trustProxy: true,
    genReqId: () => uuidv7(),
    bodyLimit: MAX_AUDIO_BYTES + 256 * 1024,
    logger: opts.logger ?? defaultLogger,
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(fastifySwagger, {
    openapi: {
      info: {
        title: 'Ghar Ka Munshi API',
        version: '0.1.0',
      },
    },
    transform: jsonSchemaTransform,
  });

  const allowedOrigins = new Set<string>([webOrigin, publicApiUrl.origin]);

  await app.register(fastifyCors, {
    delegator: (req, callback) => {
      const reqOrigin = req.headers.origin;
      const host = req.headers.host;
      const isSameHost =
        Boolean(reqOrigin && host) &&
        (reqOrigin === `https://${host}` || reqOrigin === `http://${host}`);

      callback(null, {
        origin: !reqOrigin || isSameHost || allowedOrigins.has(reqOrigin),
        credentials: true,
        methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'Accept-Language', 'X-Client-Timezone'],
        exposedHeaders: ['Retry-After'],
      });
    },
  });

  await app.register(fastifyHelmet, {
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });

  await app.register(fastifyCompress, {
    encodings: ['br', 'gzip'],
    threshold: 1024,
  });

  await app.register(fastifyCookie);

  await app.register(fastifyMultipart, {
    limits: {
      fileSize: MAX_AUDIO_BYTES,
      files: 1,
      fields: 5,
      parts: 6,
      fieldSize: 16 * 1024,
    },
    throwFileSizeLimit: true,
  });

  await app.register(fastifyRateLimit, {
    global: false,
    errorResponseBuilder: (_req, ctx) =>
      new AppError('RATE_LIMITED', 'Rate limit exceeded. Please try again later.', {
        headers: {
          'Retry-After': String(Math.max(1, Math.ceil(ctx.ttl / 1000))),
        },
      }),
  });

  const reqStartTime = Symbol('reqStartMs');
  app.addHook('onRequest', async (request) => {
    (request as unknown as Record<symbol, number>)[reqStartTime] = performance.now();
  });
  app.addHook('onSend', async (request, reply, payload) => {
    const start = (request as unknown as Record<symbol, number | undefined>)[reqStartTime];
    if (typeof start === 'number' && !reply.hasHeader('Server-Timing')) {
      const dur = Math.max(0, performance.now() - start).toFixed(1);
      reply.header('Server-Timing', `app;dur=${dur}`);
    }
    return payload;
  });

  app.setErrorHandler(createErrorHandler());

  const verifyActiveMember =
    opts.verifyActiveMember ??
    (db ? createDbActiveMemberVerifier(db) : undefined);

  await app.register(authPlugin, {
    jwtSecret: env.JWT_SECRET,
    isProduction,
    crossSiteCookies,
    secureCookies,
    ...(verifyActiveMember ? { verifyActiveMember } : {}),
  });

  const deps: AppDeps = {
    env,
    db,
    events,
    clock,
    sttProvider: opts.sttProvider ?? createSttProvider(env),
    llmProvider: opts.llmProvider ?? createLlmProvider(env),
    ttsProvider: opts.ttsProvider ?? createTtsProvider(env),
    ...(opts.checkDbReady ? { checkDbReady: opts.checkDbReady } : {}),
  };

  await app.register(
    async function apiV1(api) {
      await api.register(healthRoutes, deps);
      await api.register(authRoutes, deps);
      await api.register(householdRoutes, deps);
      await api.register(entriesRoutes, deps);
      await api.register(ttsRoutes, deps);
      await api.register(askRoutes, deps);
      await api.register(briefingRoutes, deps);
      await api.register(captureRoutes, deps);
      await api.register(voiceRoutes, deps);
    },
    { prefix: '/api/v1' },
  );

  const webDistDir =
    opts.webDistDir ?? path.resolve(import.meta.dirname, '../../../../frontend/dist');
  const hasWebDist =
    existsSync(webDistDir) && existsSync(path.join(webDistDir, 'index.html'));

  if (hasWebDist) {
    await app.register(fastifyStatic, {
      root: webDistDir,
      wildcard: true,
      setHeaders: (res, filePath) => {
        if (filePath.includes(`${path.sep}assets${path.sep}`) || filePath.includes('/assets/')) {
          res.header('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (filePath.endsWith('.html')) {
          res.header('Cache-Control', 'no-cache');
        }
      },
      allowedPath: (pathname, _root, request) => {
        const reqPath = request.url.split('?')[0] ?? request.url;
        return (
          pathname !== '/api' &&
          !pathname.startsWith('/api/') &&
          pathname !== 'api' &&
          !pathname.startsWith('api/') &&
          reqPath !== '/api' &&
          !reqPath.startsWith('/api/')
        );
      },
    });
  }

  app.setNotFoundHandler(async (request, reply) => {
    const reqPath = request.url.split('?')[0] ?? request.url;
    if (reqPath === '/api' || reqPath.startsWith('/api/')) {
      return sendNotFoundError(request, reply);
    }
    if (hasWebDist && (request.method === 'GET' || request.method === 'HEAD')) {
      return reply.sendFile('index.html');
    }
    return sendNotFoundError(request, reply);
  });

  return app;
}
