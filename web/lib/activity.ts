// RF10: the activity chart. Activity is status changes plus todos marked done
// (RF16) per local day.
import { APP_TIME_ZONE } from '@/lib/format';
import type { Status } from '@/lib/job-data';

// GET /api/activity. Dates are YYYY-MM-DD in APP_TIME_ZONE; `days` only holds
// days with count > 0, from `from` (a Sunday) to `to` (today).
export type ActivitySummary = {
  from: string;
  to: string;
  days: { date: string; count: number }[];
};

// An item of GET /api/activity/:date `events`, newest first.
export type ActivityDayEvent = {
  id: number;
  createdAt: string;
  fromStatus: Status;
  toStatus: Status;
  application: { id: number; company: string; title: string };
};

// An item of GET /api/activity/:date `todos` (RF16), newest first.
export type ActivityDayTodo = { id: number; title: string; doneAt: string };

// The day list mixes both, newest first.
export type ActivityItem =
  | { kind: 'event'; at: string; event: ActivityDayEvent }
  | { kind: 'todo'; at: string; todo: ActivityDayTodo };

export function mergeDay(events: ActivityDayEvent[], todos: ActivityDayTodo[]): ActivityItem[] {
  return [
    ...events.map((event) => ({ kind: 'event' as const, at: event.createdAt, event })),
    ...todos.map((todo) => ({ kind: 'todo' as const, at: todo.doneAt, todo })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

export type ActivityDay = { date: string; count: number };

// Fixed bands from the PRD: 0, 1, 2–3, 4–6, 7+.
export function activityLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 6) return 3;
  return 4;
}

export const ACTIVITY_LEVEL_CLASS = [
  'bg-activity-0',
  'bg-activity-1',
  'bg-activity-2',
  'bg-activity-3',
  'bg-activity-4',
] as const;

const DAY_MS = 86_400_000;

const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

// Columns of 7 days (Sunday first) from `from` to `to`. Days after `to` in the
// last column are null.
export function buildWeeks(summary: ActivitySummary): (ActivityDay | null)[][] {
  const counts = new Map(summary.days.map((day) => [day.date, day.count]));
  const weeks: (ActivityDay | null)[][] = [];
  for (let start = summary.from; start <= summary.to; start = addDays(start, 7)) {
    const week: (ActivityDay | null)[] = [];
    for (let i = 0; i < 7; i++) {
      const date = addDays(start, i);
      week.push(date > summary.to ? null : { date, count: counts.get(date) ?? 0 });
    }
    weeks.push(week);
  }
  return weeks;
}

// Dates without a time are formatted in UTC, so the day never shifts.
const monthFormat = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' });
const dayFormat = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const timeFormat = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: APP_TIME_ZONE,
});

const utc = (date: string) => new Date(`${date}T00:00:00Z`);

// A label above each column where the month changes. The first one is dropped
// when it is too close to the next to fit.
export function monthLabels(weeks: (ActivityDay | null)[][]): { column: number; label: string }[] {
  const labels: { column: number; label: string }[] = [];
  let lastMonth = -1;
  weeks.forEach((week, column) => {
    const first = week.find((day) => day !== null);
    if (!first) return;
    const month = utc(first.date).getUTCMonth();
    if (month !== lastMonth) {
      labels.push({ column, label: monthFormat.format(utc(first.date)) });
      lastMonth = month;
    }
  });
  if (labels.length > 1 && labels[1].column - labels[0].column < 3) labels.shift();
  return labels;
}

// "12 de nov."
export const formatDay = (date: string) => dayFormat.format(utc(date));

// "14:05" in APP_TIME_ZONE.
export const formatTime = (iso: string) => timeFormat.format(new Date(iso));

// "1 atividade" / "3 atividades".
export const activitiesLabel = (n: number) => `${n} ${n === 1 ? 'atividade' : 'atividades'}`;

// Tooltip and aria-label of a day.
export function dayTooltip(day: ActivityDay): string {
  const date = formatDay(day.date);
  return day.count === 0
    ? `Nenhuma atividade em ${date}`
    : `${activitiesLabel(day.count)} em ${date}`;
}
