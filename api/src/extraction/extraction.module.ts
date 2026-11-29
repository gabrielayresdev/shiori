import { Module } from '@nestjs/common';
import { ApplicationsModule } from '../applications/applications.module.js';
import { JobSourcesModule } from '../job-sources/job-sources.module.js';
import { LlmSettingsModule } from '../llm-settings/llm-settings.module.js';
import { ExtractionController } from './extraction.controller.js';
import { ExtractionService } from './extraction.service.js';
import { LlmAdapterFactory } from './llm-adapter.factory.js';

@Module({
  imports: [LlmSettingsModule, JobSourcesModule, ApplicationsModule],
  controllers: [ExtractionController],
  providers: [LlmAdapterFactory, ExtractionService],
})
export class ExtractionModule {}
