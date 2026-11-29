import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { Suspense } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { apiFetch } from '@/lib/api';
import type { ApplicationListItem } from '@/lib/job-data';
import { STATUS_LABEL } from '@/lib/labels';

export default function ApplicationsPage() {
  return (
    <section className="grid gap-4">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-semibold">Candidaturas</h1>
        <Link href="/import" className={buttonVariants()}>
          Importar vaga
        </Link>
      </div>
      {/* Reads the session cookie, so it must stream behind a boundary. */}
      <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando…</p>}>
        <ApplicationsList />
      </Suspense>
    </section>
  );
}

// Minimal list (RF04); the RF05 table replaces it.
async function ApplicationsList() {
  const res = await apiFetch('/applications');
  if (!res.ok) {
    console.error(`Loading applications failed (${res.status})`);
    return (
      <p className="text-sm text-destructive">
        Não foi possível carregar as candidaturas. Recarregue a página para tentar de novo.
      </p>
    );
  }
  const { applications } = (await res.json()) as { applications: ApplicationListItem[] };
  if (applications.length === 0) {
    return (
      <p className="text-muted-foreground">Nenhuma candidatura ainda. Importe a primeira vaga.</p>
    );
  }

  return (
    <ul className="divide-y rounded-lg border">
      {applications.map((app) => (
        <li
          key={app.id}
          id={`app-${app.id}`}
          className="flex scroll-mt-20 items-center gap-4 px-4 py-3 target:bg-amber-500/10"
        >
          <div className="grid min-w-0 flex-1 gap-0.5">
            <span className="truncate font-medium">{app.title}</span>
            <span className="truncate text-sm text-muted-foreground">{app.company}</span>
          </div>
          <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium">
            {STATUS_LABEL[app.status] ?? app.status}
          </span>
          <time
            dateTime={app.createdAt}
            title={new Date(app.createdAt).toLocaleString('pt-BR', {
              timeZone: 'America/Sao_Paulo',
            })}
            className="hidden w-24 text-right text-sm text-muted-foreground sm:block"
          >
            {relativeTime(new Date(app.createdAt).getTime())}
          </time>
          <a
            href={app.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Abrir vaga"
            className="text-muted-foreground hover:text-foreground"
          >
            <ExternalLink className="size-4" />
          </a>
        </li>
      ))}
    </ul>
  );
}

const relativeFormat = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });

// Rendered on each request (the page is dynamic), so "now" is the request time.
function relativeTime(time: number): string {
  const now = Date.now();
  const minutes = Math.round((time - now) / 60_000);
  if (Math.abs(minutes) < 60) return relativeFormat.format(minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relativeFormat.format(hours, 'hour');
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 30) return relativeFormat.format(days, 'day');
  const months = Math.round(days / 30);
  if (Math.abs(months) < 12) return relativeFormat.format(months, 'month');
  return relativeFormat.format(Math.round(days / 365), 'year');
}
