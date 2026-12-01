// RF14: A/B experiments of application approaches (docs/experiments.md).
import { z } from 'zod';
import type { Status } from '@/lib/job-data';

// Same values as the API (experiments/experiment.constants.ts).
export const EXPERIMENT_STAGES = ['applied', 'in_process', 'interview'] as const;
export type ExperimentStage = (typeof EXPERIMENT_STAGES)[number];
export type ExperimentStatus = 'active' | 'closed';
export type ReachedStage = 'saved' | 'applied' | 'in_process' | 'interview' | 'offer';

export const STAGE_RANK: Record<ReachedStage, number> = {
  saved: 0,
  applied: 1,
  in_process: 2,
  interview: 3,
  offer: 4,
};

// Same rule as the API (experiments/experiment.constants.ts): a status change
// crosses the stage when it reaches it or skips past it. rejected ranks lowest.
export function crossesStage(from: Status, to: Status, stage: ExperimentStage | null): boolean {
  if (stage === null) return false;
  const rank = (s: Status) => (s in STAGE_RANK ? STAGE_RANK[s as ReachedStage] : -1);
  return rank(from) < STAGE_RANK[stage] && rank(to) >= STAGE_RANK[stage];
}

export type Variant = { id: number; name: string; description: string | null };

// An item of GET /api/experiments.
export type ExperimentListItem = {
  id: number;
  name: string;
  hypothesis: string | null;
  stage: ExperimentStage | null;
  status: ExperimentStatus;
  createdAt: string;
  variants: (Variant & { count: number })[];
};

export type ResultApplication = {
  id: number;
  company: string;
  title: string;
  status: Status;
  stale: boolean;
  reachedStage: ReachedStage;
};

// GET /api/experiments/:id/results.
export type ExperimentResults = {
  experiment: Omit<ExperimentListItem, 'variants'>;
  variants: (Variant & { applications: ResultApplication[] })[];
};

// GET /api/applications/:id `experiments`: active ones plus closed ones
// the application is in.
export type ApplicationExperiment = {
  id: number;
  name: string;
  stage: ExperimentStage | null;
  status: ExperimentStatus;
  variants: { id: number; name: string }[];
  variantId: number | null;
};

// Funnel of one variant (D8). `entry` is the experiment's stage, or applied.
export type VariantSummary = {
  // Assigned but not at the entry stage yet: outside the base.
  beforeEntry: number;
  base: number;
  responded: number;
  // How many reached each stage above the entry (cumulative).
  reached: Partial<Record<ReachedStage, number>>;
  // Current situation, mutually exclusive, adds up to base.
  waiting: number;
  noResponse: number;
  advancedActive: number;
  offer: number;
  rejectedAtEntry: number;
  rejectedAfter: number;
};

// Stages shown as funnel rows: every one above the entry.
export function funnelStages(stage: ExperimentStage | null): ReachedStage[] {
  const entry = STAGE_RANK[stage ?? 'applied'];
  return (['in_process', 'interview', 'offer'] as const).filter((s) => STAGE_RANK[s] > entry);
}

export function summarize(
  applications: ResultApplication[],
  stage: ExperimentStage | null,
): VariantSummary {
  const entry = STAGE_RANK[stage ?? 'applied'];
  const summary: VariantSummary = {
    beforeEntry: 0,
    base: 0,
    responded: 0,
    reached: {},
    waiting: 0,
    noResponse: 0,
    advancedActive: 0,
    offer: 0,
    rejectedAtEntry: 0,
    rejectedAfter: 0,
  };
  for (const app of applications) {
    const rank = STAGE_RANK[app.reachedStage];
    if (rank < entry) {
      summary.beforeEntry++;
      continue;
    }
    summary.base++;
    const advanced = rank > entry;
    if (advanced || app.status === 'rejected') summary.responded++;
    for (const s of funnelStages(stage)) {
      if (rank >= STAGE_RANK[s]) summary.reached[s] = (summary.reached[s] ?? 0) + 1;
    }
    if (app.status === 'offer') summary.offer++;
    else if (app.status === 'rejected') {
      if (advanced) summary.rejectedAfter++;
      else summary.rejectedAtEntry++;
    } else if (!advanced) {
      if (app.stale) summary.noResponse++;
      else summary.waiting++;
    } else summary.advancedActive++;
  }
  return summary;
}

// Below this many responses across all variants, differences are likely noise (D9).
export const MIN_RESPONSES = 10;

// "3/42 · 7%", or "—" for an empty base.
export function formatRate(count: number, base: number): string {
  if (base === 0) return '—';
  return `${count}/${base} · ${Math.round((count / base) * 100)}%`;
}

// Same limits as the API (experiments/experiments.schema.ts).
export const MAX_VARIANTS = 6;

export const ExperimentFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Dê um nome ao experimento.')
    .max(100, 'No máximo 100 caracteres.'),
  hypothesis: z.string().trim().max(1000, 'No máximo 1000 caracteres.'),
  // '' = no stage.
  stage: z.enum([...EXPERIMENT_STAGES, '']),
  variants: z
    .array(
      z.object({
        name: z
          .string()
          .trim()
          .min(1, 'Dê um nome à variante.')
          .max(60, 'No máximo 60 caracteres.'),
        description: z.string().trim().max(500, 'No máximo 500 caracteres.'),
      }),
    )
    .min(2, 'Um experimento precisa de pelo menos 2 variantes.')
    .max(MAX_VARIANTS, `No máximo ${MAX_VARIANTS} variantes.`)
    .refine(
      (variants) =>
        new Set(variants.map((v) => v.name.trim().toLowerCase())).size === variants.length,
      'As variantes precisam ter nomes diferentes.',
    ),
});

export type ExperimentForm = z.infer<typeof ExperimentFormSchema>;
