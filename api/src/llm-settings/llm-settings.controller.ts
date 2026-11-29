import { Body, Controller, Get, Put } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { LLM_MODELS, PROVIDERS } from './llm-models.js';
import { type SaveLlmSettings, SaveLlmSettingsSchema } from './llm-settings.schema.js';
import { LlmSettingsService } from './llm-settings.service.js';

@Controller('settings/llm')
export class LlmSettingsController {
  constructor(private readonly settings: LlmSettingsService) {}

  @Get()
  async get(@Session() session: UserSession) {
    return { settings: await this.settings.get(session.user.id) };
  }

  @Put()
  save(
    @Session() session: UserSession,
    @Body(new ZodValidationPipe(SaveLlmSettingsSchema)) body: SaveLlmSettings,
  ) {
    return this.settings.save(session.user.id, body);
  }

  @Get('models')
  models() {
    return { providers: PROVIDERS.map((provider) => ({ provider, models: LLM_MODELS[provider] })) };
  }
}
