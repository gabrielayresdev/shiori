import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// Local dev reads .env.api; in containers the env comes from compose.
if (existsSync('.env.api')) process.loadEnvFile('.env.api');

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Not env(): it throws when the variable is unset, even for `prisma generate`
  // (run by postinstall), which needs no database. Migrate commands still fail
  // clearly without it, and the app validates it at boot (common/env.ts).
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
