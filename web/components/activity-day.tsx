'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  type ActivityDayEvent,
  type ActivityDayTodo,
  type ActivityItem,
  activitiesLabel,
  formatDay,
  formatTime,
  mergeDay,
} from '@/lib/activity';
import { applicationHref } from '@/lib/anchors';
import { ACTIVITY_DAY_ERROR, STATUS_LABEL, TRANSITION_ERROR_LABEL } from '@/lib/labels';

type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; items: ActivityItem[] };

// RF10: the status changes and done todos (RF16) of the day selected in the chart. Only mounted on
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
      const json = (await res.json().catch(() => ({}))) as {
        events?: ActivityDayEvent[];
        todos?: ActivityDayTodo[];
      };
      if (!active) return;
      if (!res.ok || !json.events || !json.todos) {
        setState({ kind: 'error', message: ACTIVITY_DAY_ERROR });
        return;
      }
      setState({ kind: 'ready', items: mergeDay(json.events, json.todos) });
    })();
    return () => {
      active = false;
    };
  }, [date, version, router]);

  return (
    <section aria-live="polite" className="grid gap-2 rounded-md border p-3">
      <h2 className="text-sm font-medium">
        {formatDay(date)} · {activitiesLabel(count)}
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
        (state.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma atividade neste dia.</p>
        ) : (
          <ul className="grid gap-2">
            {state.items.map((item) => (
              <li
                key={item.kind === 'event' ? `e${item.event.id}` : `t${item.todo.id}`}
                className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm"
              >
                <time dateTime={item.at} className="text-xs text-muted-foreground tabular-nums">
                  {formatTime(item.at)}
                </time>
                {item.kind === 'event' ? (
                  <>
                    <a
                      href={applicationHref(item.event.application.id)}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {item.event.application.company} — {item.event.application.title}
                    </a>
                    <span className="text-muted-foreground">
                      {STATUS_LABEL[item.event.fromStatus]} → {STATUS_LABEL[item.event.toStatus]}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="font-medium">{item.todo.title}</span>
                    <span className="text-muted-foreground">Tarefa concluída</span>
                  </>
                )}
              </li>
            ))}
          </ul>
        ))}
    </section>
  );
}
