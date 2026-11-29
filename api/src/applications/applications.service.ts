import { Injectable } from '@nestjs/common';
import { DuplicateApplicationError } from '../common/errors.js';
import { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { JobSourceResolver } from '../job-sources/job-source.resolver.js';
import type { CreateApplication, ListApplicationsQuery } from './applications.schema.js';
import { insertEvent } from './events.js';
import { addDays, flaggedWhere, flags, todayInAppTz } from './stale.js';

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

  // RF05 list with the RF08 flags. Filters run in the query; the default
  // order (status groups) runs here, since orderBy can't express it.
  async list(userId: string, query: ListApplicationsQuery) {
    const now = new Date();
    const and: Prisma.ApplicationWhereInput[] = [{ userId }];
    if (query.status.length > 0) and.push({ status: { in: query.status } });
    if (query.hideStale) and.push({ NOT: flaggedWhere(now) });
    if (query.deadlineWithin !== undefined) {
      const today = todayInAppTz(now);
      and.push({ deadline: { gte: today, lte: addDays(today, query.deadlineWithin) } });
    }

    const rows = await this.prisma.application.findMany({
      where: { AND: and },
      select: {
        id: true,
        company: true,
        title: true,
        status: true,
        deadline: true,
        remote: true,
        url: true,
        lastEventAt: true,
      },
    });

    const applications = rows.sort(compareDefault).map((row) => ({
      ...row,
      deadline: row.deadline ? row.deadline.toISOString().slice(0, 10) : null,
      ...flags(row, now),
    }));
    return { applications };
  }
}

type Sortable = { id: number; status: string; deadline: Date | null; lastEventAt: Date };

// saved first, then the active statuses, then rejected.
function group(status: string): number {
  if (status === 'saved') return 0;
  if (status === 'rejected') return 2;
  return 1;
}

// saved: nearest deadline first, no deadline last. Active: the longest
// without an event first. rejected: the most recent first. Ties: newest id.
function compareDefault(a: Sortable, b: Sortable): number {
  const byGroup = group(a.status) - group(b.status);
  if (byGroup !== 0) return byGroup;
  let byField: number;
  if (a.status === 'saved') {
    const da = a.deadline?.getTime() ?? Infinity;
    const db = b.deadline?.getTime() ?? Infinity;
    byField = da === db ? 0 : da < db ? -1 : 1;
  } else if (a.status === 'rejected') {
    byField = b.lastEventAt.getTime() - a.lastEventAt.getTime();
  } else {
    byField = a.lastEventAt.getTime() - b.lastEventAt.getTime();
  }
  return byField !== 0 ? byField : b.id - a.id;
}
