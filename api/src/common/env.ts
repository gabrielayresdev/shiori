import { existsSync } from 'node:fs';
import { z } from 'zod';

// Local dev reads .env.api; in containers the env comes from compose.
if (existsSync('.env.api')) process.loadEnvFile('.env.api');

const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3001),
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  PUBLIC_WEB_URL: z.url(),
  // Master key for the stored LLM API keys: base64 of exactly 32 bytes.
  LLM_KEY_ENCRYPTION_KEY: z
    .base64()
    .transform((value) => Buffer.from(value, 'base64'))
    .refine((key) => key.length === 32, 'must decode to 32 bytes'),
  ALLOWED_SIGNUP_EMAILS: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean),
    ),
});

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  // Only variable names and issues are printed, never the values.
  console.error('Invalid environment:\n' + z.prettifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;
