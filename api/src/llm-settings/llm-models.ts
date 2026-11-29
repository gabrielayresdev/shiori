// Fixed provider and model lists. The first model of each provider is the default.
// OpenAI and Anthropic come later.
export const PROVIDERS = ['gemini'] as const;
export type Provider = (typeof PROVIDERS)[number];

export const LLM_MODELS: Record<Provider, readonly string[]> = {
  gemini: ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'],
};
