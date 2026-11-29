import { Logger } from '@nestjs/common';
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
  // The body is not needed; release the connection.
  await res.body?.cancel();
  if (res.ok) return;
  // Gemini answers an invalid key with 400 API_KEY_INVALID; 401/403 cover
  // revoked or restricted keys.
  if ([400, 401, 403].includes(res.status)) throw new InvalidApiKeyError();
  logger.warn(`Gemini key check returned ${res.status}`);
  throw new ProviderUnavailableError();
}
