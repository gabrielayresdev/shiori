import { z } from 'zod';
import { ContactFormSchema, contactToForm, MAX_CONTACTS_PER_IMPORT } from '@/lib/contacts';

// Mirrors api/src/applications/application.constants.ts.
export const STATUSES = [
  'saved',
  'applied',
  'in_process',
  'interview',
  'offer',
  'rejected',
] as const;
export const SENIORITIES = ['intern', 'junior', 'mid', 'senior'] as const;
export const CONTRACTS = ['clt', 'pj', 'internship', 'temporary', 'other'] as const;
export const REMOTES = ['remote', 'hybrid', 'onsite'] as const;
// RF18: statuses whose shown deadline is the current step's date.
export const STEP_STATUSES = ['applied', 'in_process', 'interview', 'offer'] as const;

export type Status = (typeof STATUSES)[number];
export type Seniority = (typeof SENIORITIES)[number];
export type Contract = (typeof CONTRACTS)[number];
export type Remote = (typeof REMOTES)[number];

// Duplicated from api/src/extraction/job-data.schema.ts: change both together.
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
  // RF12: contacts the posting names (cleaned by the API).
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

// POST /api/extract 200 response.
export type ExtractResult = { data: JobData; source: string; externalId: string; text: string };

// GET /api/applications item. stale/expired are computed by the API (RF08).
export type ApplicationListItem = {
  id: number;
  company: string;
  title: string;
  status: Status;
  // YYYY-MM-DD.
  deadline: string | null;
  remote: Remote | null;
  url: string;
  lastEventAt: string;
  // RF18: the latest event's date (and HH:MM time), only for STEP_STATUSES.
  step: { date: string; time: string | null } | null;
  stale: boolean;
  expired: boolean;
  // RF17: saved through the MCP server (initial event by actor 'mcp').
  savedByAi: boolean;
};

// Mirrors TRANSITIONS in api/src/applications/application.constants.ts: change
// both together. Only builds the status select; the API decides.
export const TRANSITIONS: Record<Status, readonly Status[]> = {
  saved: ['applied', 'rejected'],
  applied: ['in_process', 'interview', 'offer', 'rejected'],
  in_process: ['interview', 'offer', 'rejected'],
  interview: ['in_process', 'interview', 'offer', 'rejected'],
  offer: ['rejected'],
  rejected: ['in_process'],
};

export type ActorType = 'user' | 'llm' | 'mcp' | 'script' | 'job';

// An item of GET /api/applications/:id `events`, and the POST .../transitions response.
export type TimelineEvent = {
  id: number;
  fromStatus: Status | null;
  toStatus: Status;
  actorType: ActorType;
  actorName: string;
  note: string | null;
  createdAt: string;
  // RF18: step date (YYYY-MM-DD) and wall-clock time (HH:MM), both optional.
  dueDate: string | null;
  dueTime: string | null;
};

export type Due = { date: string; time: string | null };

// RF18: the deadline the list shows. saved: the job deadline; the active
// statuses: the current step's date; rejected: none.
export function shownDeadline(app: ApplicationListItem): Due | null {
  if (app.status === 'saved') return app.deadline ? { date: app.deadline, time: null } : null;
  if ((STEP_STATUSES as readonly Status[]).includes(app.status)) return app.step;
  return null;
}

// GET /api/applications/:id `application` (RF06).
export type ApplicationDetail = {
  id: number;
  company: string;
  title: string;
  status: Status;
  seniority: Seniority | null;
  contract: Contract | null;
  location: string | null;
  remote: Remote | null;
  stack: string[];
  // YYYY-MM-DD.
  deadline: string | null;
  appliedAt: string | null;
  notes: string | null;
  url: string;
  rawText: string | null;
  createdAt: string;
  lastEventAt: string;
  stale: boolean;
  expired: boolean;
};

// Max length of a transition note (same as the API).
export const MAX_TRANSITION_NOTE = 10_000;

// RF18: native <input type="date"> / <input type="time"> values; '' is empty.
export const DueDateField = z.union([z.iso.date('Data inválida.'), z.literal('')]);
export const DueTimeField = z.union([
  z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Horário inválido.'),
  z.literal(''),
]);

// Status change form (RF07; step date RF18). A time without a date is dropped
// on submit: its field is disabled then.
export const TransitionFormSchema = z.object({
  to: z.enum(STATUSES, 'Escolha o novo status.'),
  note: z
    .string()
    .trim()
    .max(
      MAX_TRANSITION_NOTE,
      `A anotação pode ter no máximo ${MAX_TRANSITION_NOTE.toLocaleString('pt-BR')} caracteres.`,
    ),
  dueDate: DueDateField,
  dueTime: DueTimeField,
});

export type TransitionForm = z.infer<typeof TransitionFormSchema>;

// Max length of the job text kept with the application (same as the API).
export const MAX_RAW_TEXT = 20_000;

// Selects use '' for "not informed".
const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.union([z.enum(values), z.literal('')]);

// Review form. Mirrors the limits of CreateApplicationSchema in the API.
export const JobFormSchema = z.object({
  company: z
    .string()
    .trim()
    .min(1, 'Informe a empresa.')
    .max(200, 'A empresa pode ter no máximo 200 caracteres.'),
  title: z
    .string()
    .trim()
    .min(1, 'Informe o cargo.')
    .max(200, 'O cargo pode ter no máximo 200 caracteres.'),
  seniority: optionalEnum(SENIORITIES),
  contract: optionalEnum(CONTRACTS),
  remote: optionalEnum(REMOTES),
  location: z.string().trim().max(200, 'O local pode ter no máximo 200 caracteres.'),
  // Comma-separated; turned into an array on submit.
  stack: z
    .string()
    .refine((value) => parseStack(value).length <= 30, 'Informe no máximo 30 tecnologias.')
    .refine(
      (value) => parseStack(value).every((item) => item.length <= 50),
      'Cada tecnologia pode ter no máximo 50 caracteres.',
    ),
  deadline: z.union([z.iso.date('Data inválida.'), z.literal('')]),
  notes: z.string().trim().max(5000, 'As notas podem ter no máximo 5000 caracteres.'),
  // RF12.
  contacts: z
    .array(ContactFormSchema)
    .max(MAX_CONTACTS_PER_IMPORT, `Informe no máximo ${MAX_CONTACTS_PER_IMPORT} contatos.`),
});

export type JobForm = z.infer<typeof JobFormSchema>;

// Splits on commas, trims and drops case-insensitive duplicates.
export function parseStack(value: string): string[] {
  const seen = new Set<string>();
  return value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => {
      const key = item.toLowerCase();
      if (!item || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

export function jobDataToForm(data: JobData | null): JobForm {
  return {
    company: data?.company ?? '',
    title: data?.title ?? '',
    seniority: data?.seniority ?? '',
    contract: data?.contract ?? '',
    remote: data?.remote ?? '',
    location: data?.location ?? '',
    stack: data?.stack.join(', ') ?? '',
    deadline: data?.deadline ?? '',
    notes: data?.notes ?? '',
    contacts: data?.contacts.map(contactToForm) ?? [],
  };
}
