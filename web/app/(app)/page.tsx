import { Plus } from 'lucide-react';
import Link from 'next/link';
import { Suspense } from 'react';
import { ActivityChart } from '@/components/activity-chart';
import { ApplicationsFilters } from '@/components/applications-filters';
import { ApplicationsTable } from '@/components/applications-table';
import { TodoList } from '@/components/todo-list';
import { buttonVariants } from '@/components/ui/button';
import type { ActivitySummary } from '@/lib/activity';
import { apiFetch } from '@/lib/api';
import { filtersToApiSearch, hasFilters, parseFilters } from '@/lib/applications-filters';
import type { ApplicationListItem } from '@/lib/job-data';
import { applicationsCountLabel, TODOS_LOAD_ERROR } from '@/lib/labels';
import type { Todo } from '@/lib/todos';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function ApplicationsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="grid gap-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="t-h1">Candidaturas</h1>
        <Link href="/import" className={buttonVariants()}>
          <Plus aria-hidden />
          Importar vaga
        </Link>
      </div>
      <div className="grid items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Its own boundary: loads in parallel with the list, and a failure here
            leaves the list alone. */}
        <Suspense fallback={<SectionFallback>Carregando atividade…</SectionFallback>}>
          <ActivitySection />
        </Suspense>
        {/* RF11, same reasoning as the chart: its own boundary, in parallel. */}
        <Suspense fallback={<SectionFallback>Carregando tarefas…</SectionFallback>}>
          <TodosSection />
        </Suspense>
      </div>
      {/* Reads the session cookie and the URL, so it must stream behind a boundary. */}
      <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando…</p>}>
        <ApplicationsList searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

function SectionFallback({ children }: { children: string }) {
  return (
    <div className="rounded-xl border bg-card p-4 t-small text-muted-foreground">{children}</div>
  );
}

// RF10. Not tied to the table filters: always all of the user's activity.
async function ActivitySection() {
  const res = await apiFetch('/activity');
  if (!res.ok) {
    console.error(`Loading activity failed (${res.status})`);
    return <SectionError>Não foi possível carregar a atividade.</SectionError>;
  }
  return <ActivityChart summary={(await res.json()) as ActivitySummary} />;
}

function SectionError({ children }: { children: string }) {
  return <div className="rounded-xl border bg-card p-4 t-small text-destructive">{children}</div>;
}

async function TodosSection() {
  const res = await apiFetch('/todos');
  if (!res.ok) {
    console.error(`Loading todos failed (${res.status})`);
    return <SectionError>{TODOS_LOAD_ERROR}</SectionError>;
  }
  const { todos } = (await res.json()) as { todos: Todo[] };
  return <TodoList initial={todos} />;
}

async function ApplicationsList({ searchParams }: { searchParams: SearchParams }) {
  const filters = parseFilters(await searchParams);
  const res = await apiFetch(`/applications${filtersToApiSearch(filters)}`);
  if (!res.ok) {
    console.error(`Loading applications failed (${res.status})`);
    return (
      <p className="text-sm text-destructive">
        Não foi possível carregar as candidaturas. Recarregue a página para tentar de novo.
      </p>
    );
  }
  const { applications } = (await res.json()) as { applications: ApplicationListItem[] };
  // An async Server Component renders once per request, so reading the clock
  // is safe here; passed down so relative dates match on hydration.
  // eslint-disable-next-line react-hooks/purity -- request time, not a re-render
  const now = Date.now();

  if (applications.length === 0 && !hasFilters(filters)) {
    return (
      <p className="rounded-xl border bg-card p-6 text-center text-muted-foreground">
        Nenhuma candidatura ainda. Importe a primeira vaga.
      </p>
    );
  }

  return (
    <div className="grid gap-4">
      <ApplicationsFilters filters={filters} />
      {applications.length === 0 ? (
        <p className="rounded-xl border bg-card p-6 text-center text-muted-foreground">
          Nenhuma candidatura com estes filtros.
        </p>
      ) : (
        <>
          {/* The API returns every match (no pagination), so this is the filtered total. */}
          <p role="status" className="t-small text-muted-foreground">
            {applicationsCountLabel(applications.length, hasFilters(filters))}
          </p>
          <ApplicationsTable applications={applications} now={now} />
        </>
      )}
    </div>
  );
}
