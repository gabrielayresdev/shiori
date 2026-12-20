import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ActivityModule } from './activity/activity.module.js';
import { ApplicationsModule } from './applications/applications.module.js';
import { AuthModule } from './auth/auth.module.js';
import { DomainErrorFilter } from './common/domain-error.filter.js';
import { PrismaModule } from './common/prisma/prisma.module.js';
import { ExperimentsModule } from './experiments/experiments.module.js';
import { ExtractionModule } from './extraction/extraction.module.js';
import { HealthModule } from './health/health.module.js';
import { LlmSettingsModule } from './llm-settings/llm-settings.module.js';
import { McpModule } from './mcp/mcp.module.js';
import { TodosModule } from './todos/todos.module.js';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    LlmSettingsModule,
    ApplicationsModule,
    ExtractionModule,
    ActivityModule,
    TodosModule,
    ExperimentsModule,
    McpModule,
    HealthModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: DomainErrorFilter }],
})
export class AppModule {}
