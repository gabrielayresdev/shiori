import { getEnv } from '@/lib/env';

// Refuse to boot with an invalid env.
try {
  getEnv();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
