import { existsSync } from 'node:fs';
import path from 'node:path';
import { buildApp } from './app.js';
import { parseEnv } from './config/env.js';
import { closeDb, createDb } from './db/client.js';

if (!process.env.DATABASE_URL && typeof process.loadEnvFile === 'function') {
  const rootEnvPath = path.resolve(import.meta.dirname, '../../../../.env');
  if (existsSync(rootEnvPath)) {
    process.loadEnvFile(rootEnvPath);
  }
}

async function main(): Promise<void> {
  const env = parseEnv();
  const { db, sql } = createDb(env.DATABASE_URL);
  const app = await buildApp({ env, db });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    app.log.info({ signal }, 'Shutting down server');
    try {
      await app.close();
    } catch (err) {
      app.log.error({ err }, 'Error closing Fastify server');
    }
    try {
      await closeDb(sql);
    } catch (err) {
      app.log.error({ err }, 'Error closing database pool');
    }
    process.exit(0);
  };

  process.once('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.once('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  try {
    await app.listen({ host: '0.0.0.0', port: env.PORT });
  } catch (err) {
    app.log.error({ err }, 'Failed to start server');
    await closeDb(sql).catch(() => {});
    process.exit(1);
  }
}

void main();
