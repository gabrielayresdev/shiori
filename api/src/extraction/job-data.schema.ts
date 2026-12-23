import { z } from 'zod';
import { CONTRACTS, REMOTES, SENIORITIES } from '../applications/application.constants.js';

// What the LLM must return. Duplicated in web/lib/job-data.ts: change both together.
export const JobDataSchema = z.object({
  company: z.string(),
  title: z.string(),
  seniority: z.enum(SENIORITIES).nullable(),
  contract: z.enum(CONTRACTS).nullable(),
  location: z.string().nullable(),
  remote: z.enum(REMOTES).nullable(),
  stack: z.array(z.string()),
  deadline: z.iso.date().nullable(),
  // Portuguese summary of what the other fields don't hold (salary, benefits,
  // requirements, hiring process...). Pre-fills the form's notes.
  notes: z.string().nullable(),
  // RF12: people or addresses the posting names for this job. Cleaned in
  // ValidatedJobExtractor (bad email or non-LinkedIn URL → null); the user
  // reviews them before saving.
  contacts: z.array(
    z.object({
      name: z.string().nullable(),
      role: z.string().nullable(),
      email: z.string().nullable(),
      linkedinUrl: z.string().nullable(),
    }),
  ),
});

export type JobData = z.infer<typeof JobDataSchema>;

// Case-insensitive dedup that keeps the first spelling.
export function dedupeStack(stack: string[]): string[] {
  const seen = new Set<string>();
  return stack
    .map((item) => item.trim())
    .filter((item) => {
      const key = item.toLowerCase();
      if (!item || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}
