import { existsSync } from 'node:fs';
import path from 'node:path';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { buildApp } from './app.js';
import { parseServerEnv } from './config/env.js';
import { closeDb, createDb, type DbHandle } from './db/client.js';
import { households } from './db/schema.js';
import { seedDatabase } from './db/seed.js';

if (!process.env.DATABASE_URL && typeof process.loadEnvFile === 'function') {
  const rootEnvPath = path.resolve(import.meta.dirname, '../../../../.env');
  if (existsSync(rootEnvPath)) {
    process.loadEnvFile(rootEnvPath);
  }
}

async function connectAndPrepareDb(databaseUrl: string): Promise<DbHandle> {
  const handle = createDb(databaseUrl);
  const migrationsFolder = [
    path.resolve(import.meta.dirname, './db/migrations'),
    path.resolve(import.meta.dirname, '../src/db/migrations'),
  ].find((dir) => existsSync(dir));

  if (migrationsFolder) {
    await migrate(handle.db, { migrationsFolder });
  }

  const existing = await handle.db
    .select({ id: households.id })
    .from(households)
    .limit(1);

  if (existing.length === 0) {
    await seedDatabase(handle.db);
  }

  return handle;
}

async function main(): Promise<void> {
  const env = parseServerEnv();
  let dbHandle: DbHandle | null = null;

  if (env.DATABASE_URL) {
    dbHandle = await connectAndPrepareDb(env.DATABASE_URL);
  }

  const app = await buildApp({ env, db: dbHandle?.db ?? null });
  if (!dbHandle) {
    app.log.warn(
      'DATABASE_URL not set; serving UI without PostgreSQL until configured',
    );
  }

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
    if (dbHandle) {
      try {
        await closeDb(dbHandle.sql);
      } catch (err) {
        app.log.error({ err }, 'Error closing database pool');
      }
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
    if (dbHandle) {
      await closeDb(dbHandle.sql).catch(() => {});
    }
    process.exit(1);
  }
}

void main();
