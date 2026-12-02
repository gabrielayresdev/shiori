import { Injectable } from '@nestjs/common';
import {
  ApplicationNotFoundError,
  ExperimentNotFoundError,
  InvalidAssignmentError,
} from '../common/errors.js';
import { flags } from '../applications/stale.js';
import { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { upsertAssignment } from './assignments.js';
import { reachedStage } from './experiment.constants.js';
import type { CreateExperiment, UpdateExperiment } from './experiments.schema.js';

const EXPERIMENT_SELECT = {
  id: true,
  name: true,
  hypothesis: true,
  stage: true,
  status: true,
  createdAt: true,
} satisfies Prisma.ExperimentSelect;

// RF14. Every query filters by userId: another user's experiment answers 404.
@Injectable()
export class ExperimentsService {
  constructor(private readonly prisma: PrismaClient) {}

  // Active first, then newest first. count = applications assigned to the variant.
  async list(userId: string) {
    const rows = await this.prisma.experiment.findMany({
      where: { userId },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }],
      select: {
        ...EXPERIMENT_SELECT,
        variants: {
          orderBy: { id: 'asc' },
          select: {
            id: true,
            name: true,
            description: true,
            _count: { select: { assignments: true } },
          },
        },
      },
    });
    return rows.map(({ variants, ...experiment }) => ({
      ...experiment,
      variants: variants.map(({ _count, ...variant }) => ({
        ...variant,
        count: _count.assignments,
      })),
    }));
  }

  create(userId: string, body: CreateExperiment) {
    return this.prisma.experiment.create({
      data: {
        userId,
        name: body.name,
        hypothesis: body.hypothesis,
        stage: body.stage,
        variants: { create: body.variants },
      },
      select: {
        ...EXPERIMENT_SELECT,
        variants: { orderBy: { id: 'asc' }, select: VARIANT_SELECT },
      },
    });
  }

  async update(userId: string, id: number, body: UpdateExperiment) {
    const { count } = await this.prisma.experiment.updateMany({
      where: { id, userId },
      data: body,
    });
    if (count === 0) throw new ExperimentNotFoundError(`experiment ${id} not found`);
    return this.findOwned(userId, id);
  }

  // Cascades to the variants and assignments; the applications stay.
  async remove(userId: string, id: number) {
    const { count } = await this.prisma.experiment.deleteMany({ where: { id, userId } });
    if (count === 0) throw new ExperimentNotFoundError(`experiment ${id} not found`);
  }

  // The applications of each variant with how far they got. The funnel is
  // aggregated by the web app (docs/experiments.md D7, D8).
  async results(userId: string, id: number) {
    const experiment = await this.findOwned(userId, id);
    const rows = await this.prisma.applicationVariant.findMany({
      where: { experimentId: id },
      orderBy: { applicationId: 'asc' },
      select: {
        variantId: true,
        application: {
          select: {
            id: true,
            company: true,
            title: true,
            status: true,
            lastEventAt: true,
            deadline: true,
            events: { select: { toStatus: true } },
          },
        },
      },
    });
    const now = new Date();
    const { variants: experimentVariants, ...rest } = experiment;
    const variants = experimentVariants.map((variant) => ({
      ...variant,
      applications: rows
        .filter((row) => row.variantId === variant.id)
        .map(({ application: { events, lastEventAt, deadline, ...app } }) => ({
          ...app,
          stale: flags({ status: app.status, lastEventAt, deadline }, now).stale,
          reachedStage: reachedStage(events.map((e) => e.toStatus)),
        })),
    }));
    return { experiment: rest, variants };
  }

  // From the application details: any stage, closed experiments too (D6).
  async assign(userId: string, applicationId: number, experimentId: number, variantId: number) {
    await this.ownedApplication(userId, applicationId);
    const experiment = await this.findOwned(userId, experimentId);
    if (!experiment.variants.some((v) => v.id === variantId)) {
      throw new InvalidAssignmentError(`variant ${variantId} is not in experiment ${experimentId}`);
    }
    try {
      await upsertAssignment(this.prisma, applicationId, experimentId, variantId);
    } catch (error) {
      // The application or experiment was deleted after the checks above.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        throw new ExperimentNotFoundError(`experiment ${experimentId} gone while assigning`);
      }
      throw error;
    }
    return { experimentId, variantId };
  }

  // Idempotent: removing a missing assignment is fine.
  async unassign(userId: string, applicationId: number, experimentId: number) {
    await this.ownedApplication(userId, applicationId);
    await this.findOwned(userId, experimentId);
    await this.prisma.applicationVariant.deleteMany({ where: { applicationId, experimentId } });
  }

  private async findOwned(userId: string, id: number) {
    const experiment = await this.prisma.experiment.findFirst({
      where: { id, userId },
      select: {
        ...EXPERIMENT_SELECT,
        variants: { orderBy: { id: 'asc' }, select: VARIANT_SELECT },
      },
    });
    if (!experiment) throw new ExperimentNotFoundError(`experiment ${id} not found`);
    return experiment;
  }

  private async ownedApplication(userId: string, id: number) {
    const app = await this.prisma.application.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!app) throw new ApplicationNotFoundError(`application ${id} not found`);
  }
}

const VARIANT_SELECT = { id: true, name: true, description: true } satisfies Prisma.VariantSelect;

// For GET /applications/:id: the active experiments plus the closed ones the
// application is already in, each with the assigned variant or null.
export async function experimentsForApplication(
  prisma: PrismaClient,
  userId: string,
  applicationId: number,
) {
  const rows = await prisma.experiment.findMany({
    where: {
      userId,
      OR: [{ status: 'active' }, { assignments: { some: { applicationId } } }],
    },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }],
    select: {
      id: true,
      name: true,
      stage: true,
      status: true,
      variants: { orderBy: { id: 'asc' }, select: { id: true, name: true } },
      assignments: { where: { applicationId }, select: { variantId: true } },
    },
  });
  return rows.map(({ assignments, ...experiment }) => ({
    ...experiment,
    variantId: assignments[0]?.variantId ?? null,
  }));
}
