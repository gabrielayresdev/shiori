'use client';

import { Check, ChevronRight, Copy, ExternalLink } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ApplicationExperiments } from '@/components/application-experiments';
import { DeleteApplication } from '@/components/delete-application';
import { StatusChangeForm } from '@/components/status-change-form';
import { Timeline } from '@/components/timeline';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { ApplicationExperiment } from '@/lib/experiments';
import { formatDate } from '@/lib/format';
import type { ApplicationDetail as Detail, TimelineEvent } from '@/lib/job-data';
import {
  CONTRACT_LABEL,
  REMOTE_LABEL,
  SENIORITY_LABEL,
  transitionErrorMessage,
} from '@/lib/labels';
import { useCollapse } from '@/lib/use-collapse';
import { cn } from '@/lib/utils';

type Loaded = {
  application: Detail;
  events: TimelineEvent[];
  experiments: ApplicationExperiment[];
  now: number;
};
// reloadError: a reload failed after a load worked; the old data stays on screen.
type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | ({ kind: 'ready'; reloadError?: string } & Loaded);

// RF06: the expanded area of a row or card. Loads on mount, so only mount it
// when the row is open and visible.
export function ApplicationDetail({ id }: { id: number }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let active = true;
    const fail = (message: string) =>
      setState((prev) =>
        prev.kind === 'ready' ? { ...prev, reloadError: message } : { kind: 'error', message },
      );
    (async () => {
      let res: Response;
      try {
        res = await fetch(`/api/applications/${id}`, { cache: 'no-store' });
      } catch {
        if (active) fail(transitionErrorMessage({ code: 'UPSTREAM_UNAVAILABLE' }));
        return;
      }
      if (!active) return;
      if (res.status === 401) {
        router.push('/login');
        return;
      }
      const json = (await res.json().catch(() => ({}))) as Partial<Loaded> & {
        reason?: string;
        code?: string;
      };
      if (!active) return;
      if (!res.ok || !json.application || !json.events) {
        fail(loadErrorMessage(json));
        return;
      }
      setState({
        kind: 'ready',
        application: json.application,
        events: json.events,
        experiments: json.experiments ?? [],
        now: Date.now(),
      });
    })();
    return () => {
      active = false;
    };
  }, [id, version, router]);

  if (state.kind === 'loading') {
    return <p className="text-sm text-muted-foreground">Carregando…</p>;
  }
  if (state.kind === 'error') {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p role="alert" className="text-sm text-destructive">
          {state.message}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={reload}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  const { application: app, events, experiments, now, reloadError } = state;
  return (
    <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(220px,280px)]">
      <div className="grid content-start gap-4">
        {reloadError && (
          <div className="flex flex-wrap items-center gap-3">
            <p role="alert" className="text-sm text-destructive">
              {reloadError}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={reload}>
              Tentar de novo
            </Button>
          </div>
        )}
        <Details app={app} />
        {app.rawText && <JobDescription id={app.id} text={app.rawText} />}
        {/* Keyed by status: a new status resets a choice that is no longer valid. */}
        <StatusChangeForm
          key={app.status}
          applicationId={app.id}
          current={app.status}
          experiments={experiments}
          onChanged={reload}
        />
        <ApplicationExperiments
          applicationId={app.id}
          experiments={experiments}
          onChanged={reload}
        />
        <DeleteApplication applicationId={app.id} />
      </div>
      <section aria-label="Histórico" className="grid content-start gap-2">
        <h3 className="font-medium">Histórico</h3>
        <Timeline events={events} now={now} />
      </section>
    </div>
  );
}

function loadErrorMessage(body: { reason?: string; code?: string }): string {
  if (body.reason === 'application_not_found' || body.code) return transitionErrorMessage(body);
  return 'Não foi possível carregar os detalhes. Tente de novo.';
}

function Details({ app }: { app: Detail }) {
  const items: { label: string; value: ReactNode }[] = [];
  if (app.seniority) items.push({ label: 'Senioridade', value: SENIORITY_LABEL[app.seniority] });
  if (app.contract) items.push({ label: 'Contrato', value: CONTRACT_LABEL[app.contract] });
  if (app.remote) items.push({ label: 'Modelo', value: REMOTE_LABEL[app.remote] });
  if (app.location) items.push({ label: 'Local', value: app.location });
  if (app.deadline)
    items.push({ label: 'Prazo', value: <span className="num">{formatDate(app.deadline)}</span> });
  if (app.appliedAt)
    items.push({
      label: 'Aplicada em',
      value: <span className="num">{formatDate(app.appliedAt)}</span>,
    });

  return (
    <div className="grid gap-3">
      {items.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
          {items.map((item) => (
            <div key={item.label}>
              <dt className="t-small text-muted-foreground">{item.label}</dt>
              <dd>{item.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {app.stack.length > 0 && (
        <div className="grid gap-1">
          <span className="t-small text-muted-foreground">Stack</span>
          <div className="flex flex-wrap gap-1">
            {app.stack.map((tech) => (
              <Badge key={tech} variant="outline">
                {tech}
              </Badge>
            ))}
          </div>
        </div>
      )}
      {app.notes && (
        <div className="grid gap-1">
          <span className="t-small text-muted-foreground">Notas</span>
          <p className="whitespace-pre-wrap">{app.notes}</p>
        </div>
      )}
      <a
        href={app.url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 justify-self-start text-primary underline-offset-4 hover:underline"
      >
        Abrir vaga
        <ExternalLink className="size-3.5" aria-hidden />
      </a>
    </div>
  );
}

// The job's raw text, collapsed by default; opens and closes with the same
// slide as the row.
function JobDescription({ id, text }: { id: number; text: string }) {
  const [open, setOpen] = useState(false);
  const { mounted, outerProps } = useCollapse(open);
  const panelId = `job-description-${id}`;
  return (
    <div className="rounded-md border bg-card">
      <div className="flex items-center gap-1 pr-1.5">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={mounted ? panelId : undefined}
          onClick={() => setOpen((value) => !value)}
          className="flex flex-1 items-center gap-1.5 rounded-md px-3 py-2 text-left t-small font-medium hover:bg-sunken/60"
        >
          <ChevronRight
            aria-hidden
            className={cn(
              'size-4 text-muted-foreground transition-transform motion-reduce:transition-none',
              open && 'rotate-90',
            )}
          />
          Descrição da vaga
        </button>
        <CopyButton text={text} />
      </div>
      {mounted && (
        <div id={panelId} {...outerProps}>
          <p className="max-h-96 overflow-y-auto border-t px-3 py-2 text-sm whitespace-pre-wrap">
            {text}
          </p>
        </div>
      )}
    </div>
  );
}

// Copies the job's raw text; the icon turns into a check for a moment.
function CopyButton({ text }: { text: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    let next: 'copied' | 'failed' = 'copied';
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      next = 'failed';
    }
    setState(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), 2000);
  }

  const label =
    state === 'copied'
      ? 'Texto copiado'
      : state === 'failed'
        ? 'Não foi possível copiar'
        : 'Copiar texto da vaga';
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={copy}
        aria-label={label}
        title={label}
        className={cn(state === 'failed' && 'text-destructive')}
      >
        {state === 'copied' ? <Check aria-hidden /> : <Copy aria-hidden />}
      </Button>
      <span role="status" className="sr-only">
        {state === 'idle' ? '' : label}
      </span>
    </>
  );
}
