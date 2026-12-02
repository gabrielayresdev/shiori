import { Info, TriangleAlert } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  type ExperimentResults,
  formatRate,
  funnelStages,
  MIN_RESPONSES,
  type ReachedStage,
  summarize,
  type VariantSummary,
} from '@/lib/experiments';
import { experimentStageLabel } from '@/lib/labels';

const REACHED_LABEL: Partial<Record<ReachedStage, string>> = {
  in_process: 'Chegaram a "Em processo"',
  interview: 'Chegaram à entrevista',
  offer: 'Chegaram à oferta',
};

type Row = { label: string; value: (s: VariantSummary) => string; indent?: boolean };

// RF14, D8/D9: the funnel per variant, aggregated here from the API's
// per-application data. Rejections are split only in this view.
export function ExperimentResultsTable({ results }: { results: ExperimentResults }) {
  const { experiment, variants } = results;
  const summaries = variants.map((variant) => summarize(variant.applications, experiment.stage));
  const totalBase = summaries.reduce((sum, s) => sum + s.base, 0);
  const totalResponses = summaries.reduce((sum, s) => sum + s.responded, 0);
  const anyBeforeEntry = summaries.some((s) => s.beforeEntry > 0);
  const rate = (pick: (s: VariantSummary) => number) => (s: VariantSummary) =>
    formatRate(pick(s), s.base);

  const funnel: Row[] = [
    { label: 'Tiveram resposta', value: rate((s) => s.responded) },
    ...funnelStages(experiment.stage).map((stage) => ({
      label: REACHED_LABEL[stage]!,
      value: rate((s) => s.reached[stage] ?? 0),
      indent: true,
    })),
  ];
  const current: Row[] = [
    { label: 'Aguardando resposta', value: rate((s) => s.waiting) },
    { label: 'Sem resposta (parada)', value: rate((s) => s.noResponse) },
    { label: 'Avançaram e seguem ativas', value: rate((s) => s.advancedActive) },
    { label: 'Com oferta', value: rate((s) => s.offer) },
    { label: 'Rejeitadas sem avançar', value: rate((s) => s.rejectedAtEntry) },
    { label: 'Rejeitadas depois de avançar', value: rate((s) => s.rejectedAfter) },
  ];

  if (variants.every((variant) => variant.applications.length === 0)) {
    return (
      <p className="text-muted-foreground">
        Nenhuma vaga neste experimento ainda.{' '}
        {experiment.stage
          ? `A variante é escolhida ao mudar uma vaga para "${experimentStageLabel(experiment.stage)}".`
          : 'Atribua uma variante pelos detalhes de uma vaga.'}
      </p>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-48" />
              {variants.map((variant) => (
                <TableHead key={variant.id} className="min-w-36 whitespace-normal">
                  <span className="font-semibold">{variant.name}</span>
                  {variant.description && (
                    <span className="block text-xs font-normal text-muted-foreground">
                      {variant.description}
                    </span>
                  )}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell className="font-medium">
                {experiment.stage
                  ? `Vagas que chegaram a "${experimentStageLabel(experiment.stage)}"`
                  : 'Vagas enviadas'}
              </TableCell>
              {summaries.map((s, i) => (
                <TableCell key={variants[i].id} className="font-medium tabular-nums">
                  {s.base}
                </TableCell>
              ))}
            </TableRow>
            <Section title="Até onde chegaram" rows={funnel} summaries={summaries} ids={variants} />
            <Section title="Situação atual" rows={current} summaries={summaries} ids={variants} />
            {anyBeforeEntry && (
              <TableRow>
                <TableCell className="text-muted-foreground">
                  {experiment.stage ? 'Ainda não chegaram à etapa' : 'Ainda não enviadas'}
                </TableCell>
                {summaries.map((s, i) => (
                  <TableCell key={variants[i].id} className="text-muted-foreground tabular-nums">
                    {s.beforeEntry}
                  </TableCell>
                ))}
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {totalBase > 0 && totalResponses < MIN_RESPONSES && (
        <p className="flex gap-2 text-sm text-amber-700 dark:text-amber-400">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          Poucas respostas para concluir ({totalResponses} no total): diferenças assim podem ser
          acaso.
        </p>
      )}
      <p className="flex gap-2 text-sm text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />A variante é escolhida por você. Se
        uma versão foi para vagas mais alinhadas ao seu perfil, o resultado fica enviesado: tente
        alternar as variantes sem escolher pela vaga.
      </p>
    </div>
  );
}

function Section({
  title,
  rows,
  summaries,
  ids,
}: {
  title: string;
  rows: Row[];
  summaries: VariantSummary[];
  ids: { id: number }[];
}) {
  return (
    <>
      <TableRow className="hover:bg-transparent">
        <TableCell
          colSpan={summaries.length + 1}
          className="pt-4 text-xs font-medium tracking-wide text-muted-foreground uppercase"
        >
          {title}
        </TableCell>
      </TableRow>
      {rows.map((row) => (
        <TableRow key={row.label}>
          <TableCell className={row.indent ? 'pl-6' : undefined}>{row.label}</TableCell>
          {summaries.map((s, i) => (
            <TableCell key={ids[i].id} className="tabular-nums">
              {row.value(s)}
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}
