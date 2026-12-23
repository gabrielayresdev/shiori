import { z } from 'zod';
import { RouteIdSchema } from '../common/route-id.js';
import { text } from '../common/text.js';
import { TransitionAssignmentsSchema } from '../experiments/experiments.schema.js';
import { dedupeStack } from '../extraction/job-data.schema.js';
import { CONTRACTS, REMOTES, SENIORITIES, STATUSES } from './application.constants.js';
import { ContactsOnCreateSchema } from './contacts.schema.js';

// Reviewed job data sent by the import form. source/externalId are not
// accepted: the server recomputes them from the url.
export const CreateApplicationSchema = z.object({
  url: z.string().trim().min(1).max(2048),
  company: text(1, 200),
  title: text(1, 200),
  seniority: z.enum(SENIORITIES).nullable(),
  contract: z.enum(CONTRACTS).nullable(),
  location: text(0, 200)
    .nullable()
    .transform((value) => value || null),
  remote: z.enum(REMOTES).nullable(),
  stack: z.array(text(1, 50)).max(30).transform(dedupeStack),
  deadline: z.iso.date().nullable(),
  notes: text(0, 5000)
    .optional()
    .transform((value) => value || undefined),
  // The job text sent to the LLM, kept for later reading.
  rawText: text(0, 20_000)
    .optional()
    .transform((value) => value || undefined),
  // RF12: reviewed contacts, saved in the same transaction. Missing means none.
  contacts: ContactsOnCreateSchema,
});

export type CreateApplication = z.infer<typeof CreateApplicationSchema>;

// GET /applications filters (RF05). Query values arrive as strings.
export const ListApplicationsQuerySchema = z.object({
  // Comma-separated statuses; empty or missing means all.
  status: z
    .string()
    .optional()
    .transform((value) => [...new Set(value?.split(',').filter(Boolean))])
    .pipe(z.array(z.enum(STATUSES)).max(STATUSES.length)),
  // Hides both stale and expired applications.
  hideStale: z
    .enum(['1', 'true', '0', 'false'])
    .optional()
    .transform((value) => value === '1' || value === 'true'),
  // Deadline between today and today + N days, any status.
  deadlineWithin: z.coerce.number().int().min(1).max(365).optional(),
  // Free-text search; each whitespace-separated term must match some field.
  // Extra terms are dropped rather than rejected, so a long paste never
  // breaks the list.
  q: z
    .string()
    .max(200)
    .optional()
    .transform((value) =>
      [...new Set(value?.toLowerCase().split(/\s+/).filter(Boolean))].slice(0, 10),
    ),
});

export type ListApplicationsQuery = z.infer<typeof ListApplicationsQuerySchema>;

export const ApplicationIdSchema = RouteIdSchema;

// POST /applications/:id/transitions (RF07).
export const TransitionSchema = z.object({
  to: z.enum(STATUSES),
  // Portuguese, shown in the timeline.
  note: text(0, 10_000)
    .optional()
    .transform((value) => value || undefined),
  // RF14: variants chosen in the same change, written in its transaction.
  assignments: TransitionAssignmentsSchema.optional(),
});

export type TransitionBody = z.infer<typeof TransitionSchema>;
