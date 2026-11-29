import { z } from 'zod';
import { LLM_MODELS, PROVIDERS } from './llm-models.js';

export const SaveLlmSettingsSchema = z
  .object({
    provider: z.enum(PROVIDERS),
    model: z.string(),
    // Omitted to keep the saved key (same provider only).
    // Printable ASCII only: anything else can't go in an HTTP header.
    apiKey: z
      .string()
      .trim()
      .min(8)
      .max(512)
      .regex(/^[\x21-\x7e]+$/)
      .optional(),
  })
  .refine(({ provider, model }) => LLM_MODELS[provider].includes(model), {
    message: 'unknown model for provider',
    path: ['model'],
  });

export type SaveLlmSettings = z.infer<typeof SaveLlmSettingsSchema>;
