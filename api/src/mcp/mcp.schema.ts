import { z } from 'zod';
import { CONTRACTS, REMOTES, SENIORITIES } from '../applications/application.constants.js';
import { RouteIdSchema } from '../common/route-id.js';
import { text } from '../common/text.js';

// POST /settings/mcp-keys. The name becomes the actor_name of saved jobs.
export const CreateMcpKeySchema = z.strictObject({ name: text(1, 100) });

export type CreateMcpKey = z.infer<typeof CreateMcpKeySchema>;

export const McpKeyIdSchema = RouteIdSchema;

// save_job input as the assistant sees it (JSON Schema built by the SDK), so
// no transforms here. Optional fields may be left out or null; the handler
// fills them in and validates with CreateApplicationSchema, the RF04 rules.
export const SaveJobInputShape = {
  url: z
    .string()
    .describe('Link to the job posting (http or https). Identifies the job for deduplication.'),
  company: z.string().describe('Hiring company name.'),
  title: z.string().describe('Job title, as written in the posting.'),
  seniority: z
    .enum(SENIORITIES)
    .nullable()
    .optional()
    .describe('Seniority level; leave out when the posting does not say.'),
  contract: z
    .enum(CONTRACTS)
    .nullable()
    .optional()
    .describe(
      'Contract type: clt (Brazilian formal employment), pj (contractor), internship, temporary or other.',
    ),
  location: z.string().nullable().optional().describe('City/state/country, as in the posting.'),
  remote: z.enum(REMOTES).nullable().optional().describe('Work model.'),
  stack: z
    .array(z.string())
    .nullable()
    .optional()
    .describe('Technologies the posting asks for, one per item (at most 30).'),
  deadline: z
    .string()
    .nullable()
    .optional()
    .describe('Application deadline as YYYY-MM-DD; leave out when there is none.'),
  notes: z
    .string()
    .nullable()
    .optional()
    .describe('Free notes for the user (up to 5000 characters).'),
  rawText: z
    .string()
    .nullable()
    .optional()
    .describe('Full job description text, kept for later reading (up to 20000 characters).'),
};
