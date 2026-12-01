import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { NewExperiment } from '@/components/new-experiment';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { apiFetch } from '@/lib/api';
import type { ExperimentListItem } from '@/lib/experiments';
import { EXPERIMENT_STATUS_LABEL, experimentStageLabel } from '@/lib/labels';

export const metadata: Metadata = { title: 'Experimentos · Shiori' };

// RF14: list and create.
export default function ExperimentsPage() {
  return (
    <section className="grid gap-4">
      <div className="grid gap-1">
        <h1 className="text-xl font-semibold">Experimentos</h1>
        <p className="text-sm text-muted-foreground">
          Compare abordagens de candidatura, como currículo escrito por você contra gerado por IA.
        </p>
      </div>
      <NewExperiment />
      {/* Reads the session cookie, so it must stream behind a boundary. */}
      <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando…</p>}>
        <ExperimentsList />
      </Suspense>
    </section>
  );
}

async function ExperimentsList() {
  const res = await apiFetch('/experiments');
  if (!res.ok) {
    console.error(`Loading experiments failed (${res.status})`);
    return (
      <p className="text-sm text-destructive">
        Não foi possível carregar os experimentos. Recarregue a página para tentar de novo.
      </p>
    );
  }
  const { experiments } = (await res.json()) as { experiments: ExperimentListItem[] };
  if (experiments.length === 0) {
    return <p className="text-muted-foreground">Nenhum experimento ainda.</p>;
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {experiments.map((experiment) => (
        <Link key={experiment.id} href={`/experiments/${experiment.id}`} className="group">
          <Card className="h-full transition-colors group-hover:bg-muted/50">
            <CardHeader>
              <div className="flex items-start justify-between gap-2">
                <CardTitle>{experiment.name}</CardTitle>
                <Badge variant={experiment.status === 'active' ? 'default' : 'secondary'}>
                  {EXPERIMENT_STATUS_LABEL[experiment.status]}
                </Badge>
              </div>
              <CardDescription>Etapa: {experimentStageLabel(experiment.stage)}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-1">
              {experiment.variants.map((variant) => (
                <div key={variant.id} className="flex justify-between gap-2">
                  <span className="truncate">
                    {variant.name}
                    {variant.description && (
                      <span className="text-muted-foreground"> · {variant.description}</span>
                    )}
                  </span>
                  <span className="shrink-0 text-muted-foreground tabular-nums">
                    {variant.count} {variant.count === 1 ? 'vaga' : 'vagas'}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        </Link>
      ))}
    </div>
  );
}
