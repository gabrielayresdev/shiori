// Dates shown on the site, in the user's time zone (the API uses the same one).
export const APP_TIME_ZONE = 'America/Sao_Paulo';

const relativeFormat = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });

// "há 3 dias". Callers pass "now", so server and client renders can agree.
export function relativeTime(time: number, now: number): string {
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

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { timeZone: APP_TIME_ZONE });
}

// A YYYY-MM-DD date (no time zone) as dd/mm/aaaa.
export function formatDate(date: string): string {
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}

// RF18: a step date, "25/01/2027" or "23/12/2026 às 14:00".
export function formatDue(date: string, time: string | null): string {
  return time ? `${formatDate(date)} às ${time}` : formatDate(date);
}

// Today in APP_TIME_ZONE as YYYY-MM-DD.
export function todayInAppTz(now: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

// Whole days from today to a YYYY-MM-DD date (negative when past).
export function daysUntil(date: string, today: string): number {
  return Math.round(
    (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
  );
}
