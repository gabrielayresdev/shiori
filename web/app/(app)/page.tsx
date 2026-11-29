import Link from 'next/link';
import { Suspense } from 'react';
import { ApplicationsFilters } from '@/components/applications-filters';
import { ApplicationsTable } from '@/components/applications-table';
import { buttonVariants } from '@/components/ui/button';
import { apiFetch } from '@/lib/api';
import { filtersToApiSearch, hasFilters, parseFilters } from '@/lib/applications-filters';
import type { ApplicationListItem } from '@/lib/job-data';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function ApplicationsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="grid gap-4">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-semibold">Candidaturas</h1>
        <Link href="/import" className={buttonVariants()}>
          Importar vaga
        </Link>
      </div>
      {/* Reads the session cookie and the URL, so it must stream behind a boundary. */}
      <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando…</p>}>
        <ApplicationsList searchParams={searchParams} />
      </Suspense>
    </section>
  );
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
      <p className="text-muted-foreground">Nenhuma candidatura ainda. Importe a primeira vaga.</p>
    );
  }

  return (
    <div className="grid gap-4">
      <ApplicationsFilters filters={filters} />
      {applications.length === 0 ? (
        <p className="text-muted-foreground">Nenhuma candidatura com estes filtros.</p>
      ) : (
        <ApplicationsTable applications={applications} now={now} />
      )}
    </div>
  );
}
