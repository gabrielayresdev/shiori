import { CalendarX2, Clock } from 'lucide-react';
import type { Status } from '@/lib/job-data';
import { EXPIRED_LABEL, STALE_LABEL, STATUS_LABEL, STATUS_PILL_CLASS } from '@/lib/labels';
import { cn } from '@/lib/utils';

// Status is a filled pill with a dot, so color is never the only cue.
export function StatusPill({ status, className }: { status: Status; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-5 shrink-0 items-center gap-1.5 rounded-full px-2 text-xs font-medium whitespace-nowrap',
        STATUS_PILL_CLASS[status],
        className,
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {STATUS_LABEL[status]}
    </span>
  );
}

// Flags are outlined and come after the status: dashed for "no answer"
// (something went quiet), solid vermilion for "deadline passed".
export function FlagPill({ flag }: { flag: 'stale' | 'expired' }) {
  const stale = flag === 'stale';
  const Icon = stale ? Clock : CalendarX2;
  return (
    <span
      className={cn(
        'inline-flex h-5 shrink-0 items-center gap-1 rounded-full border bg-card px-1.5 text-[11px] whitespace-nowrap',
        stale
          ? 'border-dashed border-flag-stale text-flag-stale'
          : 'border-flag-expired text-flag-expired',
      )}
    >
      <Icon aria-hidden className="size-3" />
      {stale ? STALE_LABEL : EXPIRED_LABEL}
    </span>
  );
}
