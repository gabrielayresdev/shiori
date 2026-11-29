import { Injectable } from '@nestjs/common';
import { encryptSecret } from '../common/crypto.js';
import { ApiKeyRequiredError } from '../common/errors.js';
import { PrismaClient } from '../generated/prisma/client.js';
import { KEY_VALIDATORS } from './key-validators.js';
import type { SaveLlmSettings } from './llm-settings.schema.js';

// What the frontend may see: never the key, only its last 4 characters.
const PUBLIC_FIELDS = { provider: true, model: true, apiKeyLast4: true, updatedAt: true } as const;

@Injectable()
export class LlmSettingsService {
  constructor(private readonly prisma: PrismaClient) {}

  get(userId: string) {
    return this.prisma.llmSettings.findUnique({ where: { userId }, select: PUBLIC_FIELDS });
  }

  async save(userId: string, { provider, model, apiKey }: SaveLlmSettings) {
    if (apiKey === undefined) {
      // Keeping the saved key only makes sense for the provider it belongs to.
      // One conditional update, so there is no gap between the check and the write.
      const { count } = await this.prisma.llmSettings.updateMany({
        where: { userId, provider },
        data: { model },
      });
      if (count === 0) throw new ApiKeyRequiredError();
      return this.prisma.llmSettings.findUniqueOrThrow({
        where: { userId },
        select: PUBLIC_FIELDS,
      });
    }

    await KEY_VALIDATORS[provider](apiKey);
    const keyData = {
      provider,
      model,
      apiKeyEnc: new Uint8Array(encryptSecret(apiKey, userId)),
      apiKeyLast4: apiKey.slice(-4),
    };
    return this.prisma.llmSettings.upsert({
      where: { userId },
      create: { userId, ...keyData },
      update: keyData,
      select: PUBLIC_FIELDS,
    });
  }
}
