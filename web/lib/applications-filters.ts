import { type Status, STATUSES } from '@/lib/job-data';

// RF05 filters, kept in the URL of the home page and forwarded to the API.
export type ApplicationFilters = {
  status: Status[];
  // Shown deadline (job deadline or, RF18, step date) in the next 7 days.
  deadlineSoon: boolean;
  // Hides stale and expired applications.
  hideStale: boolean;
  // Free-text search over company, title, stack, location and notes.
  q: string;
};

export const SEARCH_MAX_LENGTH = 200;

export const EMPTY_FILTERS: ApplicationFilters = {
  status: [],
  deadlineSoon: false,
  hideStale: false,
  q: '',
};

export const DEADLINE_SOON_DAYS = 7;

type SearchParams = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

// Unknown values are dropped, so a hand-edited URL never breaks the page.
export function parseFilters(params: SearchParams): ApplicationFilters {
  const status = (first(params.status) ?? '')
    .split(',')
    .filter((value): value is Status => (STATUSES as readonly string[]).includes(value));
  return {
    status: [...new Set(status)],
    deadlineSoon: first(params.deadline) === 'soon',
    hideStale: first(params.hideStale) === '1',
    q: (first(params.q) ?? '').trim().slice(0, SEARCH_MAX_LENGTH),
  };
}

// The home page's query string.
export function filtersToSearch(filters: ApplicationFilters): string {
  const params = new URLSearchParams();
  if (filters.status.length > 0) params.set('status', filters.status.join(','));
  if (filters.deadlineSoon) params.set('deadline', 'soon');
  if (filters.hideStale) params.set('hideStale', '1');
  if (filters.q) params.set('q', filters.q);
  const search = params.toString();
  return search ? `?${search}` : '';
}

// The API's query string for GET /applications.
export function filtersToApiSearch(filters: ApplicationFilters): string {
  const params = new URLSearchParams();
  if (filters.status.length > 0) params.set('status', filters.status.join(','));
  if (filters.deadlineSoon) params.set('deadlineWithin', String(DEADLINE_SOON_DAYS));
  if (filters.hideStale) params.set('hideStale', '1');
  if (filters.q) params.set('q', filters.q);
  const search = params.toString();
  return search ? `?${search}` : '';
}

export function hasFilters(filters: ApplicationFilters): boolean {
  return filters.status.length > 0 || filters.deadlineSoon || filters.hideStale || filters.q !== '';
}
