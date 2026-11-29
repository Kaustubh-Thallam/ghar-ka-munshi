import { existsSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'drizzle-kit';

if (
  !process.env.DATABASE_URL &&
  !process.env.DIRECT_URL &&
  typeof process.loadEnvFile === 'function'
) {
  for (const candidate of [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '../../../.env'),
    path.resolve(import.meta.dirname, '../../../.env'),
  ]) {
    if (existsSync(candidate)) {
      process.loadEnvFile(candidate);
      break;
    }
  }
}

function deriveDirectUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl);
  if (parsed.hostname.includes('-pooler.')) {
    parsed.hostname = parsed.hostname.replace('-pooler.', '.');
  }
  return parsed.toString();
}

const migrationUrl = process.env.DIRECT_URL
  ? process.env.DIRECT_URL
  : process.env.DATABASE_URL
    ? deriveDirectUrl(process.env.DATABASE_URL)
    : 'postgresql://postgres:postgres@localhost:5432/postgres';

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
  dialect: 'postgresql',
  dbCredentials: { url: migrationUrl },
  strict: true,
  verbose: true,
});
