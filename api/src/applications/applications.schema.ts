import { z } from 'zod';
import { sanitizeText } from '../common/text.js';
import { dedupeStack } from '../extraction/job-data.schema.js';
import { CONTRACTS, REMOTES, SENIORITIES } from './application.constants.js';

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
