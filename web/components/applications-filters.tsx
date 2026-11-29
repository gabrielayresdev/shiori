'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useOptimistic, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import {
  type ApplicationFilters,
  DEADLINE_SOON_DAYS,
  filtersToSearch,
  hasFilters,
} from '@/lib/applications-filters';
import { type Status, STATUSES } from '@/lib/job-data';
import { STATUS_LABEL } from '@/lib/labels';
import { cn } from '@/lib/utils';

// The filters live in the URL; the page reloads the list from the API.
export function ApplicationsFilters({ filters: current }: { filters: ApplicationFilters }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  // Shows each click at once and lets the next click build on it while the
  // server render for the previous one is still pending.
  const [filters, setFilters] = useOptimistic(current);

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

  return (
    <div className="grid gap-3" aria-busy={pending}>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por status">
        {STATUSES.map((status) => {
          const active = filters.status.includes(status);
          return (
            <button
              key={status}
              type="button"
              aria-pressed={active}
              onClick={() => toggleStatus(status)}
              className={cn(
                'rounded-full border px-3 py-1 text-sm transition-colors',
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {STATUS_LABEL[status]}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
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
            onClick={() => apply({ status: [], deadlineSoon: false, hideStale: false })}
          >
            Limpar filtros
          </Button>
        )}
        {pending && <span className="text-sm text-muted-foreground">Carregando…</span>}
      </div>
    </div>
  );
}
