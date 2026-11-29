import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { PrismaModule } from './common/prisma/prisma.module.js';

@Module({
  imports: [PrismaModule, AuthModule],
})
export class AppModule {}
