import { Injectable } from '@nestjs/common';
import { LlmNotConfiguredError } from '../common/errors.js';
import type { Provider } from '../llm-settings/llm-models.js';
import { LlmSettingsService } from '../llm-settings/llm-settings.service.js';
import { GeminiAdapter } from './adapters/gemini.adapter.js';
import type { LlmConfig, LlmJobAdapter } from './llm-job-adapter.port.js';
import { ValidatedJobExtractor } from './validated-extractor.js';

// One adapter per provider; the Record makes a new provider fail to compile
// until it has an adapter.
const ADAPTERS: Record<Provider, new (config: LlmConfig) => LlmJobAdapter> = {
  gemini: GeminiAdapter,
};

@Injectable()
export class LlmAdapterFactory {
  constructor(private readonly settings: LlmSettingsService) {}

  // Builds the extractor from the user's stored settings. The decrypted key
  // lives only inside the adapter.
  async forUser(userId: string): Promise<ValidatedJobExtractor> {
    const settings = await this.settings.getDecrypted(userId);
    if (!settings) throw new LlmNotConfiguredError();
    const Adapter = ADAPTERS[settings.provider];
    return new ValidatedJobExtractor(
      new Adapter({ model: settings.model, apiKey: settings.apiKey }),
    );
  }
}
