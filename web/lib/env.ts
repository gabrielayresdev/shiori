import { z } from 'zod';

const EnvSchema = z.object({
  // Trailing slashes would produce `//path` URLs.
  API_INTERNAL_URL: z.url().transform((url) => url.replace(/\/+$/, '')),
});

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | undefined;

// Read lazily so `next build` works without runtime env; instrumentation.ts
// calls this at server start so a missing variable still stops the boot.
export function getEnv(): Env {
  if (cached) return cached;
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error('Invalid environment:\n' + z.prettifyError(parsed.error));
  }
  cached = parsed.data;
  return cached;
}
