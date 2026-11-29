import { Injectable } from '@nestjs/common';
import { DuplicateApplicationError } from '../common/errors.js';
import { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { JobSourceResolver } from '../job-sources/job-source.resolver.js';
import type { CreateApplication } from './applications.schema.js';
import { insertEvent } from './events.js';

@Injectable()
export class ApplicationsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly resolver: JobSourceResolver,
  ) {}

  async findDuplicateId(userId: string, source: string, externalId: string) {
    const existing = await this.prisma.application.findUnique({
      where: { userId_source_externalId: { userId, source, externalId } },
      select: { id: true },
    });
    return existing?.id ?? null;
  }

  // Creating a row with the default 'saved' status is not a status change, so
  // it does not go through transition(); the initial event has no from status.
  async create(userId: string, body: CreateApplication) {
    const { rawText, deadline, ...fields } = body;
    const { url, source, externalId } = this.resolver.resolve(body.url);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const application = await tx.application.create({
          data: {
            ...fields,
            url: url.href,
            userId,
            source,
            externalId,
            deadline: deadline ? new Date(`${deadline}T00:00:00Z`) : null,
            raw: rawText ? { text: rawText } : Prisma.DbNull,
          },
          select: { id: true },
        });
        await insertEvent(tx, {
          applicationId: application.id,
          fromStatus: null,
          toStatus: 'saved',
          actorType: 'user',
          actorName: userId,
          metadata: { source },
        });
        return application;
      });
    } catch (error) {
      // The /extract check can't prevent a race; the unique key settles it.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const id = await this.findDuplicateId(userId, source, externalId);
        if (id !== null) throw new DuplicateApplicationError(id);
      }
      throw error;
    }
  }

  // Minimal list for the home page; RF05 replaces it.
  async list(userId: string) {
    const applications = await this.prisma.application.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, company: true, title: true, status: true, url: true, createdAt: true },
    });
    return { applications };
  }
}
