import { z } from 'zod';

// Shapes returned by the API's /settings/llm routes.
export type LlmSettings = {
  provider: string;
  model: string;
  apiKeyLast4: string;
  updatedAt: string;
};

export type LlmProviderModels = { provider: string; models: string[] };

// Mirrors SaveLlmSettingsSchema in api/src/llm-settings/llm-settings.schema.ts;
// the API also checks that the model belongs to the provider.
export const LlmSettingsFormSchema = z.object({
  provider: z.string().min(1, 'Escolha o provedor.'),
  model: z.string().min(1, 'Escolha o modelo.'),
  // Blank keeps the saved key.
  apiKey: z
    .string()
    .trim()
    .max(512, 'A chave pode ter no máximo 512 caracteres.')
    .refine((key) => key === '' || key.length >= 8, 'A chave parece curta demais.')
    .refine((key) => /^[\x21-\x7e]*$/.test(key), 'A chave tem caracteres inválidos.'),
});

export type LlmSettingsForm = z.infer<typeof LlmSettingsFormSchema>;
