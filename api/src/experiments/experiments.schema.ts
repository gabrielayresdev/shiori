import { z } from 'zod';
import { RouteIdSchema } from '../common/route-id.js';
import { text } from '../common/text.js';
import { EXPERIMENT_STAGES, EXPERIMENT_STATUSES } from './experiment.constants.js';

const name = text(1, 100);
const hypothesis = text(0, 1000)
  .nullish()
  .transform((value) => value || null);
const stage = z.enum(EXPERIMENT_STAGES).nullable();
// A serial id in a JSON body (route ids use RouteIdSchema).
const bodyId = z.number().int().positive().max(2_147_483_647);

const VariantSchema = z.object({
  name: text(1, 60),
  description: text(0, 500)
    .nullish()
    .transform((value) => value || null),
});

export const CreateExperimentSchema = z.object({
  name,
  hypothesis,
  stage,
  variants: z
    .array(VariantSchema)
    .min(2)
    .max(6)
    .refine(
      (variants) => new Set(variants.map((v) => v.name.toLowerCase())).size === variants.length,
      'variant names must be unique',
    ),
});
export type CreateExperiment = z.infer<typeof CreateExperimentSchema>;

// Variants and stage are fixed once created: a new stage would re-base the
// results of what is already assigned (docs/experiments.md §1).
export const UpdateExperimentSchema = z
  .strictObject({
    name: name.optional(),
    hypothesis: hypothesis.optional(),
    status: z.enum(EXPERIMENT_STATUSES).optional(),
  })
  .refine((body) => Object.keys(body).length > 0, 'nothing to update');
export type UpdateExperiment = z.infer<typeof UpdateExperimentSchema>;

export const AssignVariantSchema = z.strictObject({ variantId: bodyId });
export type AssignVariant = z.infer<typeof AssignVariantSchema>;

export const ExperimentIdSchema = RouteIdSchema;

// Assignments sent along with a status change (POST /applications/:id/transitions).
export const TransitionAssignmentsSchema = z
  .array(
    z.strictObject({
      experimentId: bodyId,
      variantId: bodyId,
    }),
  )
  .max(20)
  .refine(
    (list) => new Set(list.map((a) => a.experimentId)).size === list.length,
    'one variant per experiment',
  );
export type TransitionAssignments = z.infer<typeof TransitionAssignmentsSchema>;
