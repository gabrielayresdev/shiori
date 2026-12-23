import { Bot, CalendarClock, User } from 'lucide-react';
import { DateEditor } from '@/components/date-editor';
import { formatDateTime, formatDue, relativeTime } from '@/lib/format';
import type { TimelineEvent } from '@/lib/job-data';
import { STATUS_LABEL, USER_ACTOR_LABEL } from '@/lib/labels';
import { cn } from '@/lib/utils';

type Props = {
  applicationId: number;
  events: TimelineEvent[];
  now: number;
  // Reloads the details after a step date is saved.
  onChanged: () => void;
};

// RF06: status changes, newest first, with the actor and the note. The newest
// dot is vermilion (where you are); the older ones are hollow. RF18: each
// status change shows its step date, editable inline; the initial event has
// none (its date is the job deadline).
export function Timeline({ applicationId, events, now, onChanged }: Props) {
  if (events.length === 0) {
    return <p className="t-small text-muted-foreground">Sem atualizações.</p>;
  }
  return (
    <ol className="grid">
      {events.map((event, index) => {
        const isUser = event.actorType === 'user';
        const ActorIcon = isUser ? User : Bot;
        return (
          <li key={event.id} className="relative grid gap-0.5 pb-4 pl-5 last:pb-0">
            {index < events.length - 1 && (
              <span
                aria-hidden
                className="absolute top-3 bottom-0 left-[3.5px] w-px bg-border-strong"
              />
            )}
            <span
              aria-hidden
              className={cn(
                'absolute top-[7px] left-0 size-2 rounded-full',
                index === 0 ? 'bg-shu' : 'border border-border-strong bg-card',
              )}
            />
            <span className="flex flex-wrap items-center gap-1">
              <span className="font-medium">{STATUS_LABEL[event.toStatus]}</span>
              <span aria-hidden className="text-muted-foreground">
                ·
              </span>
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <ActorIcon className="size-3.5" aria-hidden />
                <span className="sr-only">{isUser ? 'Pessoa:' : 'Automação:'}</span>
                {isUser ? USER_ACTOR_LABEL : event.actorName}
              </span>
            </span>
            <time
              dateTime={event.createdAt}
              title={formatDateTime(event.createdAt)}
              className="num text-xs text-muted-foreground"
            >
              {relativeTime(new Date(event.createdAt).getTime(), now)}
            </time>
            {event.fromStatus !== null && (
              <DateEditor
                value={event.dueDate ? { date: event.dueDate, time: event.dueTime } : null}
                withTime
                editLabel={event.dueDate ? 'Editar data da etapa' : 'Adicionar data da etapa'}
                url={`/api/applications/${applicationId}/events/${event.id}`}
                body={(value) => ({ dueDate: value?.date ?? null, dueTime: value?.time ?? null })}
                onSaved={onChanged}
              >
                {event.dueDate ? (
                  <span className="inline-flex items-center gap-1 t-small">
                    <CalendarClock className="size-3.5 text-muted-foreground" aria-hidden />
                    <span className="sr-only">Data da etapa:</span>
                    <span className="num">{formatDue(event.dueDate, event.dueTime)}</span>
                  </span>
                ) : (
                  <span className="t-small text-muted-foreground">Sem data</span>
                )}
              </DateEditor>
            )}
            {event.note && (
              <p className="mt-1 max-h-48 overflow-y-auto t-small whitespace-pre-wrap">
                {event.note}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
