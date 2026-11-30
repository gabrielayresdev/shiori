import { Bot, User } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { formatDateTime, relativeTime } from '@/lib/format';
import type { TimelineEvent } from '@/lib/job-data';
import { STATUS_BADGE_CLASS, STATUS_LABEL, USER_ACTOR_LABEL } from '@/lib/labels';

// RF06: status changes, newest first, with the actor and the note.
export function Timeline({ events, now }: { events: TimelineEvent[]; now: number }) {
  if (events.length === 0) {
    return <p className="text-sm text-muted-foreground">Sem atualizações.</p>;
  }
  return (
    <ol className="grid">
      {events.map((event, index) => {
        const isUser = event.actorType === 'user';
        const ActorIcon = isUser ? User : Bot;
        return (
          <li key={event.id} className="relative grid gap-1 pb-4 pl-5 last:pb-0">
            {index < events.length - 1 && (
              <span aria-hidden className="absolute top-3 bottom-0 left-[4.5px] w-px bg-border" />
            )}
            <span
              aria-hidden
              className="absolute top-1.5 left-0 size-2.5 rounded-full border-2 border-background bg-foreground/60"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge className={STATUS_BADGE_CLASS[event.toStatus]}>
                {STATUS_LABEL[event.toStatus]}
              </Badge>
              <time
                dateTime={event.createdAt}
                title={formatDateTime(event.createdAt)}
                className="text-xs text-muted-foreground"
              >
                {relativeTime(new Date(event.createdAt).getTime(), now)}
              </time>
            </div>
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <ActorIcon className="size-3.5" aria-hidden />
              <span className="sr-only">{isUser ? 'Pessoa:' : 'Automação:'}</span>
              {isUser ? USER_ACTOR_LABEL : event.actorName}
            </span>
            {event.note && <p className="text-sm whitespace-pre-wrap">{event.note}</p>}
          </li>
        );
      })}
    </ol>
  );
}
