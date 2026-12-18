'use client';

import { SearchIcon } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useOptimistic, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  type ApplicationFilters,
  DEADLINE_SOON_DAYS,
  EMPTY_FILTERS,
  filtersToSearch,
  hasFilters,
  SEARCH_MAX_LENGTH,
} from '@/lib/applications-filters';
import { type Status, STATUSES } from '@/lib/job-data';
import { STATUS_LABEL } from '@/lib/labels';
import { cn } from '@/lib/utils';

// Wait for a pause in typing before reloading the list.
const SEARCH_DEBOUNCE_MS = 300;

// Same hue as each status pill's text.
const STATUS_DOT_CLASS: Record<Status, string> = {
  saved: 'text-status-saved-foreground',
  applied: 'text-status-applied-foreground',
  in_process: 'text-status-in-process-foreground',
  interview: 'text-status-interview-foreground',
  offer: 'text-status-offer-foreground',
  rejected: 'text-status-rejected-foreground',
};

// The filters live in the URL; the page reloads the list from the API.
export function ApplicationsFilters({ filters: current }: { filters: ApplicationFilters }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  // Shows each click at once and lets the next click build on it while the
  // server render for the previous one is still pending.
  const [filters, setFilters] = useOptimistic(current);
  // What is typed; it reaches the URL after a pause.
  const [search, setSearch] = useState(current.q);
  // The last q this box sent to the URL, to tell its own navigations apart
  // from outside ones (nav link, back button), which reset the box.
  const [appliedQ, setAppliedQ] = useState(current.q);
  const [prevQ, setPrevQ] = useState(current.q);
  if (current.q !== prevQ) {
    setPrevQ(current.q);
    if (current.q !== appliedQ) {
      setAppliedQ(current.q);
      setSearch(current.q);
    }
  }

  function apply(next: ApplicationFilters) {
    startTransition(() => {
      setFilters(next);
      router.replace(`${pathname}${filtersToSearch(next)}`, { scroll: false });
    });
  }

  function toggleStatus(status: Status) {
    const selected = filters.status.includes(status)
      ? filters.status.filter((value) => value !== status)
      : [...filters.status, status];
    // Keep the canonical order, so the URL doesn't depend on click order.
    apply({ ...filters, status: STATUSES.filter((value) => selected.includes(value)) });
  }

  useEffect(() => {
    const q = search.trim();
    if (q === filters.q) return;
    const timer = setTimeout(() => {
      setAppliedQ(q);
      apply({ ...filters, q });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // apply only reads router/pathname, which are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, filters]);

  function clearAll() {
    setSearch('');
    setAppliedQ('');
    apply(EMPTY_FILTERS);
  }

  const noStatus = filters.status.length === 0;

  return (
    <div className="grid gap-3" aria-busy={pending}>
      <div className="relative max-w-md">
        <SearchIcon
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          maxLength={SEARCH_MAX_LENGTH}
          placeholder="Buscar por empresa, cargo, tecnologia, local…"
          aria-label="Buscar candidaturas"
          className="pl-8"
        />
      </div>
      {/* Several statuses can be on at once (RF05); "Todas" clears them. */}
      <div className="flex flex-wrap gap-1" role="group" aria-label="Filtrar por status">
        <button
          type="button"
          aria-pressed={noStatus}
          onClick={() => apply({ ...filters, status: [] })}
          className={chipClass(noStatus)}
        >
          Todas
        </button>
        {STATUSES.map((status) => {
          const active = filters.status.includes(status);
          return (
            <button
              key={status}
              type="button"
              aria-pressed={active}
              onClick={() => toggleStatus(status)}
              className={chipClass(active)}
            >
              <span
                aria-hidden
                className={cn('size-1.5 rounded-full bg-current', STATUS_DOT_CLASS[status])}
              />
              {STATUS_LABEL[status]}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Label className="font-normal">
          <Checkbox
            checked={filters.deadlineSoon}
            onCheckedChange={(checked) => apply({ ...filters, deadlineSoon: checked })}
          />
          Prazo nos próximos {DEADLINE_SOON_DAYS} dias
        </Label>
        <Label className="font-normal">
          <Checkbox
            checked={filters.hideStale}
            onCheckedChange={(checked) => apply({ ...filters, hideStale: checked })}
          />
          Esconder paradas e vencidas
        </Label>
        {hasFilters(filters) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={clearAll}
          >
            Limpar filtros
          </Button>
        )}
        {pending && <span className="t-small text-muted-foreground">Carregando…</span>}
      </div>
    </div>
  );
}

function chipClass(active: boolean) {
  return cn(
    'inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 t-small transition-colors',
    active
      ? 'border-border-strong bg-card font-medium text-foreground'
      : 'border-transparent text-muted-foreground hover:bg-sunken hover:text-foreground',
  );
}
