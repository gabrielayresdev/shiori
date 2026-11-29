// One adapter per LLM provider. It only calls the provider and returns the
// parsed JSON; validation and retries live in ValidatedJobExtractor.
export interface LlmJobAdapter {
  // Throws InvalidApiKeyError or LlmUnavailableError, never retried. Throws
  // MalformedLlmOutputError for output that is not usable JSON (retried).
  extractRaw(text: string, feedback?: string): Promise<unknown>;
}

export type LlmConfig = { model: string; apiKey: string };

// Output that could not be read as JSON (blocked, empty or truncated answer).
// Counts as a failed attempt; `message` is for logs and holds no output.
export class MalformedLlmOutputError extends Error {}
