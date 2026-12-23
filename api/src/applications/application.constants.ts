// Domain enum values. The DB stores them as text; Zod schemas and types derive from here.

export const STATUSES = [
  'saved',
  'applied',
  'in_process',
  'interview',
  'offer',
  'rejected',
] as const;
export type Status = (typeof STATUSES)[number];

export const SENIORITIES = ['intern', 'junior', 'mid', 'senior'] as const;
export type Seniority = (typeof SENIORITIES)[number];

export const CONTRACTS = ['clt', 'pj', 'internship', 'temporary', 'other'] as const;
export type Contract = (typeof CONTRACTS)[number];

export const REMOTES = ['remote', 'hybrid', 'onsite'] as const;
export type Remote = (typeof REMOTES)[number];

// Allowed status changes (PRD §9). transition() is the only place that applies them.
export const TRANSITIONS: Record<Status, readonly Status[]> = {
  saved: ['applied', 'rejected'],
  applied: ['in_process', 'interview', 'offer', 'rejected'],
  in_process: ['interview', 'offer', 'rejected'],
  interview: ['in_process', 'interview', 'offer', 'rejected'],
  offer: ['rejected'],
  // The company got back in touch.
  rejected: ['in_process'],
};

// RF18: statuses whose shown deadline is the latest event's step date
// (saved shows the job deadline; rejected shows none).
export const STEP_STATUSES = ['applied', 'in_process', 'interview', 'offer'] as const;

// Statuses a non-user actor can't leave when the user set them (PRD §9).
export const MANUAL_DECISIONS: readonly Status[] = ['rejected', 'offer'];
