import { z } from 'zod';
import { sanitizeText } from '../common/text.js';
import { dedupeStack } from '../extraction/job-data.schema.js';
import { CONTRACTS, REMOTES, SENIORITIES, STATUSES } from './application.constants.js';

// A string with NUL and lone surrogates removed (Postgres rejects both), then
// trimmed and length-checked.
const text = (min: number, max: number) =>
  z.string().transform(sanitizeText).pipe(z.string().trim().min(min).max(max));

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
});

export type ListApplicationsQuery = z.infer<typeof ListApplicationsQuerySchema>;

// Route :id. Capped at Postgres int4, so a huge id answers 400, not a 500
// from Prisma.
// Digits only: Number() would also accept '0x10', '1e1' or ' 12 '.
export const ApplicationIdSchema = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .pipe(z.number().max(2_147_483_647));

// POST /applications/:id/transitions (RF07).
export const TransitionSchema = z.object({
  to: z.enum(STATUSES),
  // Portuguese, shown in the timeline.
  note: text(0, 2000)
    .optional()
    .transform((value) => value || undefined),
});

export type TransitionBody = z.infer<typeof TransitionSchema>;
