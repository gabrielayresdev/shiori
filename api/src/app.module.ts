import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AuthModule } from './auth/auth.module.js';
import { DomainErrorFilter } from './common/domain-error.filter.js';
import { PrismaModule } from './common/prisma/prisma.module.js';
import { LlmSettingsModule } from './llm-settings/llm-settings.module.js';

@Module({
  imports: [PrismaModule, AuthModule, LlmSettingsModule],
  providers: [{ provide: APP_FILTER, useClass: DomainErrorFilter }],
})
export class AppModule {}
