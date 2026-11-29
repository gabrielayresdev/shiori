import { existsSync } from 'node:fs';
import { defineConfig, env } from 'prisma/config';

// Local dev reads .env.api; in containers the env comes from compose.
if (existsSync('.env.api')) process.loadEnvFile('.env.api');

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: env('DATABASE_URL') },
});
