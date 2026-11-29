import { Logger } from '@nestjs/common';
import { z } from 'zod';
import {
  InvalidApiKeyError,
  LlmConfigInvalidError,
  LlmUnavailableError,
} from '../../common/errors.js';
import { JobDataSchema } from '../job-data.schema.js';
import {
  BlockedLlmInputError,
  type LlmConfig,
  type LlmJobAdapter,
  MalformedLlmOutputError,
} from '../llm-job-adapter.port.js';
import { systemInstructions, userContent } from '../prompt.js';

// Budget: fetch 10 s + 3 attempts × 25 s = 85 s, under the BFF's 90 s.
const TIMEOUT_MS = 25_000;

// Refusals that the same text would hit again.
const BLOCKED_FINISH_REASONS = new Set([
  'SAFETY',
  'PROHIBITED_CONTENT',
  'BLOCKLIST',
  'SPII',
  'IMAGE_SAFETY',
  'RECITATION',
]);

// Zod's JSON Schema without the keywords Gemini's subset doesn't take: $schema
// and the long date `pattern` (`format: date` stays). Zod still validates the output.
const RESPONSE_SCHEMA = JSON.parse(
  JSON.stringify(z.toJSONSchema(JobDataSchema), (key, value: unknown) =>
    key === '$schema' || key === 'pattern' ? undefined : value,
  ),
) as Record<string, unknown>;

// Never log the key, the request headers or the response body.
export class GeminiAdapter implements LlmJobAdapter {
  private readonly logger = new Logger(GeminiAdapter.name);

  constructor(private readonly config: LlmConfig) {}

  async extractRaw(text: string, feedback?: string): Promise<unknown> {
    const started = Date.now();
    // The users are in Brazil: "amanhã" must resolve against their date, not UTC's.
    const today = saoPauloDate(new Date());
    let res: Response;
    try {
      res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.config.model)}:generateContent`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': this.config.apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstructions(today) }] },
            contents: [{ role: 'user', parts: [{ text: userContent(text, feedback) }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              responseJsonSchema: RESPONSE_SCHEMA,
            },
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
      );
    } catch (error) {
      this.logger.warn(
        `${this.config.model} request failed: ${error instanceof Error ? error.name : 'unknown'}`,
      );
      throw new LlmUnavailableError('gemini request failed');
    }

    const body: unknown = await res.json().catch(() => null);
    const duration = Date.now() - started;
    if (!res.ok) {
      const error = GeminiErrorSchema.safeParse(body);
      const status = error.success ? error.data.error.status : undefined;
      this.logger.warn(
        `${this.config.model} returned ${res.status} ${status ?? ''} in ${duration}ms`,
      );
      // Same rules as the key check in key-validators.ts.
      const keyRejected =
        res.status === 401 ||
        res.status === 403 ||
        (res.status === 400 &&
          error.success &&
          !!error.data.error.details?.some((detail) => detail.reason?.startsWith('API_KEY_')));
      if (keyRejected) throw new InvalidApiKeyError();
      // A retired model or a project the provider won't serve (region, billing):
      // retrying won't help. INVALID_ARGUMENT stays llm_unavailable: it can be
      // our own request's fault, which the settings can't fix.
      if (res.status === 404 || status === 'FAILED_PRECONDITION') {
        throw new LlmConfigInvalidError(`gemini status ${res.status}`);
      }
      throw new LlmUnavailableError(`gemini status ${res.status}`);
    }

    const parsed = GeminiResponseSchema.safeParse(body);
    if (!parsed.success) throw new MalformedLlmOutputError('unexpected response shape');
    const { candidates, promptFeedback } = parsed.data;
    const candidate = candidates?.[0];
    this.logger.log(
      `${this.config.model} ${res.status} in ${duration}ms, finishReason ${candidate?.finishReason ?? 'none'}`,
    );
    if (promptFeedback?.blockReason) {
      throw new BlockedLlmInputError(`prompt blocked: ${promptFeedback.blockReason}`);
    }
    if (candidate?.finishReason && BLOCKED_FINISH_REASONS.has(candidate.finishReason)) {
      throw new BlockedLlmInputError(`answer blocked: ${candidate.finishReason}`);
    }
    if (!candidate) {
      throw new MalformedLlmOutputError('no usable candidate');
    }
    const output = candidate.content?.parts?.map((part) => part.text ?? '').join('') ?? '';
    try {
      return JSON.parse(output) as unknown;
    } catch {
      throw new MalformedLlmOutputError('output is not valid JSON');
    }
  }
}

// YYYY-MM-DD in America/Sao_Paulo, built from parts so it doesn't depend on a
// locale's format.
function saoPauloDate(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

const GeminiErrorSchema = z.object({
  error: z.object({
    status: z.string().optional(),
    details: z.array(z.object({ reason: z.string().optional() })).optional(),
  }),
});

const GeminiResponseSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z
          .object({ parts: z.array(z.object({ text: z.string().optional() })).optional() })
          .optional(),
        finishReason: z.string().optional(),
      }),
    )
    .optional(),
  promptFeedback: z.object({ blockReason: z.string().optional() }).optional(),
});
