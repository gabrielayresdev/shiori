import { Controller, Get, HttpCode } from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { PrismaClient } from '../generated/prisma/client.js';

// Deploy health check (docs/ci-cd.md D8), reached through the BFF at
// /api/health. Anonymous and data-free: it only proves api and database are up.
// A database error gets Nest's default 500.
@AllowAnonymous()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaClient) {}

  @Get()
  @HttpCode(204)
  async check(): Promise<void> {
    await this.prisma.$queryRaw`SELECT 1`;
  }
}
