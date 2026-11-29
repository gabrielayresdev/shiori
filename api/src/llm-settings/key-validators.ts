import { Logger } from '@nestjs/common';
import { z } from 'zod';
import { InvalidApiKeyError, ProviderUnavailableError } from '../common/errors.js';
import type { Provider } from './llm-models.js';

const TIMEOUT_MS = 10_000;
const logger = new Logger('KeyValidators');

// Each validator makes one cheap call to the provider. It throws InvalidApiKeyError
// when the provider rejects the key, ProviderUnavailableError when the check cannot run.
// Never log the key or the request headers.
export const KEY_VALIDATORS: Record<Provider, (apiKey: string) => Promise<void>> = {
  gemini: validateGeminiKey,
};

async function validateGeminiKey(apiKey: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', {
      headers: { 'x-goog-api-key': apiKey },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    logger.warn(`Gemini key check failed: ${error instanceof Error ? error.name : 'unknown'}`);
    throw new ProviderUnavailableError();
  }
  if (res.ok) {
    // The body is not needed; release the connection.
    await res.body?.cancel();
    return;
  }
  // 401/403 cover revoked or restricted keys.
  if (res.status === 401 || res.status === 403) {
    await res.body?.cancel();
    throw new InvalidApiKeyError();
  }
  // Gemini also uses 400 for problems that are not the key (unsupported region,
  // billing), so only an API_KEY_* reason (API_KEY_INVALID, API_KEY_EXPIRED...)
  // means the key was rejected.
  const error = GeminiErrorSchema.safeParse(await res.json().catch(() => null));
  const status = error.success ? error.data.error.status : undefined;
  if (res.status === 400 && error.success) {
    const reasons = error.data.error.details?.map((detail) => detail.reason);
    if (reasons?.some((reason) => reason?.startsWith('API_KEY_'))) {
      throw new InvalidApiKeyError();
    }
  }
  // The status code and Google's error status carry no key material.
  logger.warn(`Gemini key check returned ${res.status} ${status ?? ''}`.trim());
  throw new ProviderUnavailableError();
}

// Google's error body: { error: { code, message, status, details: [{ reason }] } }.
const GeminiErrorSchema = z.object({
  error: z.object({
    status: z.string().optional(),
    details: z.array(z.object({ reason: z.string().optional() })).optional(),
  }),
});
