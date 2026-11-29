import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.js';

export type DbClient = PostgresJsDatabase<typeof schema>;

export interface DbHandle {
  db: DbClient;
  sql: postgres.Sql;
  close: () => Promise<void>;
}

export function createDb(databaseUrl: string): DbHandle {
  const sql = postgres(databaseUrl, {
    prepare: false, // required for Neon PgBouncer (-pooler) transaction pooling
    max: 10,
    idle_timeout: 20,
    connect_timeout: 10,
  });
  const db = drizzle(sql, { schema });
  return {
    db,
    sql,
    close: () => closeDb(sql),
  };
}

export async function closeDb(sql: postgres.Sql): Promise<void> {
  await sql.end({ timeout: 5 });
}
