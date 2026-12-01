import type { Status } from '../applications/application.constants.js';

// Statuses an experiment can be tied to: the variant select shows up in the
// status change to that status. null (no stage) means assignment only from
// the application details.
export const EXPERIMENT_STAGES = ['applied', 'in_process', 'interview'] as const;
export type ExperimentStage = (typeof EXPERIMENT_STAGES)[number];

export const EXPERIMENT_STATUSES = ['active', 'closed'] as const;
export type ExperimentStatus = (typeof EXPERIMENT_STATUSES)[number];

// How far an application got. rejected has no rank: it ends a path, it isn't a step.
export const STAGE_RANK: Partial<Record<Status, number>> = {
  saved: 0,
  applied: 1,
  in_process: 2,
  interview: 3,
  offer: 4,
};

// Whether a status change from -> to crosses an experiment's stage, so its
// variant can be chosen in it: reaching the stage itself, or skipping past it
// (applied -> interview crosses in_process). rejected ranks below everything.
export function crossesStage(from: Status, to: Status, stage: string | null): boolean {
  if (stage === null) return false;
  const target = STAGE_RANK[stage as Status]!;
  return (STAGE_RANK[from] ?? -1) < target && (STAGE_RANK[to] ?? -1) >= target;
}

export type ReachedStage = 'saved' | 'applied' | 'in_process' | 'interview' | 'offer';

// The furthest stage among an application's event statuses. Skipped steps
// count as passed (applied -> interview passed in_process), and a later
// interview -> in_process doesn't lower it.
export function reachedStage(statuses: string[]): ReachedStage {
  let best: ReachedStage = 'saved';
  for (const status of statuses) {
    const rank = STAGE_RANK[status as Status];
    if (rank !== undefined && rank > STAGE_RANK[best]!) best = status as ReachedStage;
  }
  return best;
}
