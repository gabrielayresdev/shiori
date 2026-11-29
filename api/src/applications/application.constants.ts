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
