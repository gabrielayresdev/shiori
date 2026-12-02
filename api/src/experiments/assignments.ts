import type { Status } from '../applications/application.constants.js';
import type { Prisma } from '../generated/prisma/client.js';
import { InvalidAssignmentError } from '../common/errors.js';
import { crossesStage } from './experiment.constants.js';
import type { TransitionAssignments } from './experiments.schema.js';

// Writes the variants chosen in a status change, inside transition()'s
// transaction: a bad assignment rolls the status change back with it. Each
// experiment must be the user's, active, and its stage crossed by this change. The
// caller has already checked that the application is the user's.
export async function assignVariants(
  tx: Prisma.TransactionClient,
  input: {
    userId: string;
    applicationId: number;
    from: Status;
    to: Status;
    assignments: TransitionAssignments;
  },
) {
  if (input.assignments.length === 0) return;
  const ids = input.assignments.map((a) => a.experimentId);
  const experiments = await tx.experiment.findMany({
    where: { id: { in: ids }, userId: input.userId },
    select: { id: true, stage: true, status: true, variants: { select: { id: true } } },
  });
  const byId = new Map(experiments.map((e) => [e.id, e]));

  for (const { experimentId, variantId } of input.assignments) {
    const experiment = byId.get(experimentId);
    if (
      !experiment ||
      experiment.status !== 'active' ||
      !crossesStage(input.from, input.to, experiment.stage) ||
      !experiment.variants.some((v) => v.id === variantId)
    ) {
      throw new InvalidAssignmentError(
        `experiment ${experimentId} / variant ${variantId} can't be assigned on ${input.from} -> ${input.to}`,
      );
    }
    await upsertAssignment(tx, input.applicationId, experimentId, variantId);
  }
}

export function upsertAssignment(
  tx: Prisma.TransactionClient,
  applicationId: number,
  experimentId: number,
  variantId: number,
) {
  return tx.applicationVariant.upsert({
    where: { applicationId_experimentId: { applicationId, experimentId } },
    create: { applicationId, experimentId, variantId },
    update: { variantId, assignedAt: new Date() },
  });
}
