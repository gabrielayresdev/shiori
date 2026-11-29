import type { Prisma } from '../generated/prisma/client.js';
import type { Status } from './application.constants.js';

// RF08: an application is stale when it has gone without an event for longer
// than its status allows. Statuses missing here never become stale.
export const STALE_AFTER_DAYS: Partial<Record<Status, number>> = {
  applied: 30,
  in_process: 21,
  interview: 14,
};

// "Today" for deadlines (expired, deadline filter) is the user's local date.
export const APP_TIME_ZONE = 'America/Sao_Paulo';

const DAY_MS = 86_400_000;

const dateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// Today's date in APP_TIME_ZONE as a UTC midnight Date, the same shape Prisma
// uses for `@db.Date` columns such as `deadline`.
export function todayInAppTz(now: Date): Date {
  return new Date(`${dateFormat.format(now)}T00:00:00Z`);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

function staleCutoffs(now: Date) {
  return Object.entries(STALE_AFTER_DAYS).map(([status, days]) => ({
    status: status as Status,
    cutoff: addDays(now, -days),
  }));
}

type Flaggable = { status: string; lastEventAt: Date; deadline: Date | null };

export function flags(app: Flaggable, now: Date): { stale: boolean; expired: boolean } {
  const days = STALE_AFTER_DAYS[app.status as Status];
  return {
    stale: days !== undefined && app.lastEventAt < addDays(now, -days),
    expired: app.status === 'saved' && app.deadline !== null && app.deadline < todayInAppTz(now),
  };
}

// The same rule as flags(), as a Prisma filter: matches stale or expired rows.
// Used under NOT, so every branch must be false, never NULL, for a row that
// isn't flagged: `deadline < today` is NULL for a NULL deadline, and NOT NULL
// would drop every saved row without a deadline. Hence `not: null`.
export function flaggedWhere(now: Date): Prisma.ApplicationWhereInput {
  return {
    OR: [
      ...staleCutoffs(now).map(({ status, cutoff }) => ({ status, lastEventAt: { lt: cutoff } })),
      { status: 'saved', deadline: { not: null, lt: todayInAppTz(now) } },
    ],
  };
}
