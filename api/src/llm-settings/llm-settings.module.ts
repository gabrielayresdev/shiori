import { Module } from '@nestjs/common';
import { LlmSettingsController } from './llm-settings.controller.js';
import { LlmSettingsService } from './llm-settings.service.js';

@Module({
  controllers: [LlmSettingsController],
  providers: [LlmSettingsService],
  exports: [LlmSettingsService],
})
export class LlmSettingsModule {}
