'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { type ActivityDayEvent, formatDay, formatTime, updatesLabel } from '@/lib/activity';
import { applicationHref } from '@/lib/anchors';
import { ACTIVITY_DAY_ERROR, STATUS_LABEL, TRANSITION_ERROR_LABEL } from '@/lib/labels';

type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; events: ActivityDayEvent[] };

// RF10: the status changes of the day selected in the chart. Only mounted on
// the client, after a click, so applicationHref can read the viewport.
export function ActivityDayList({ date, count }: { date: string; count: number }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [version, setVersion] = useState(0);
  const retry = useCallback(() => {
    setState({ kind: 'loading' });
    setVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      let res: Response;
      try {
        res = await fetch(`/api/activity/${date}`, { cache: 'no-store' });
      } catch {
        if (active)
          setState({ kind: 'error', message: TRANSITION_ERROR_LABEL.UPSTREAM_UNAVAILABLE });
        return;
      }
      if (!active) return;
      if (res.status === 401) {
        router.push('/login');
        return;
      }
      const json = (await res.json().catch(() => ({}))) as { events?: ActivityDayEvent[] };
      if (!active) return;
      if (!res.ok || !json.events) {
        setState({ kind: 'error', message: ACTIVITY_DAY_ERROR });
        return;
      }
      setState({ kind: 'ready', events: json.events });
    })();
    return () => {
      active = false;
    };
  }, [date, version, router]);

  return (
    <section aria-live="polite" className="grid gap-2 rounded-md border p-3">
      <h2 className="text-sm font-medium">
        {formatDay(date)} · {updatesLabel(count)}
      </h2>
      {state.kind === 'loading' && <p className="text-sm text-muted-foreground">Carregando…</p>}
      {state.kind === 'error' && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-destructive">
            {state.message}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={retry}>
            Tentar de novo
          </Button>
        </div>
      )}
      {state.kind === 'ready' &&
        (state.events.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma atualização neste dia.</p>
        ) : (
          <ul className="grid gap-2">
            {state.events.map((event) => (
              <li
                key={event.id}
                className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm"
              >
                <time
                  dateTime={event.createdAt}
                  className="text-xs text-muted-foreground tabular-nums"
                >
                  {formatTime(event.createdAt)}
                </time>
                <a
                  href={applicationHref(event.application.id)}
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {event.application.company} — {event.application.title}
                </a>
                <span className="text-muted-foreground">
                  {STATUS_LABEL[event.fromStatus]} → {STATUS_LABEL[event.toStatus]}
                </span>
              </li>
            ))}
          </ul>
        ))}
    </section>
  );
}
