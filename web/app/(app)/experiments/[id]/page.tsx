import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ExperimentActions } from '@/components/experiment-actions';
import { ExperimentResultsTable } from '@/components/experiment-results';
import { Badge } from '@/components/ui/badge';
import { apiFetch } from '@/lib/api';
import type { ExperimentResults } from '@/lib/experiments';
import { EXPERIMENT_STATUS_LABEL, experimentStageLabel } from '@/lib/labels';

export const metadata: Metadata = { title: 'Experimento · Shiori' };

// RF14: results of one experiment.
export default function ExperimentPage({ params }: PageProps<'/experiments/[id]'>) {
  return (
    <section className="grid gap-4">
      <Link href="/experiments" className="text-sm text-muted-foreground hover:text-foreground">
        ← Experimentos
      </Link>
      {/* Reads the session cookie, so it must stream behind a boundary. */}
      <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando…</p>}>
        <Results params={params} />
      </Suspense>
    </section>
  );
}

async function Results({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Same rule as the API's RouteIdSchema: a bad id is a 404 page, not a 400.
  if (!/^[1-9]\d{0,9}$/.test(id)) notFound();
  const res = await apiFetch(`/experiments/${id}/results`);
  if (res.status === 404 || res.status === 400) notFound();
  if (!res.ok) {
    console.error(`Loading experiment results failed (${res.status})`);
    return (
      <p className="text-sm text-destructive">
        Não foi possível carregar o experimento. Recarregue a página para tentar de novo.
      </p>
    );
  }
  const results = (await res.json()) as ExperimentResults;
  const { experiment } = results;
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold">{experiment.name}</h1>
            <Badge variant={experiment.status === 'active' ? 'default' : 'secondary'}>
              {EXPERIMENT_STATUS_LABEL[experiment.status]}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Etapa: {experimentStageLabel(experiment.stage)}
          </p>
          {experiment.hypothesis && (
            <p className="text-sm whitespace-pre-wrap">Hipótese: {experiment.hypothesis}</p>
          )}
        </div>
        <ExperimentActions id={experiment.id} status={experiment.status} />
      </div>
      <ExperimentResultsTable results={results} />
    </div>
  );
}
