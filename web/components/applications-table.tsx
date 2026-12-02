'use client';

import {
  type Column,
  createColumnHelper,
  createSortedRowModel,
  FlexRender,
  type Row,
  rowExpandingFeature,
  rowSortingFeature,
  sortFn_text,
  tableFeatures,
  useTable,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ExternalLink } from 'lucide-react';
import { Fragment, type MouseEvent, useMemo } from 'react';
import { ApplicationDetail } from '@/components/application-detail';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cardAnchorId, rowAnchorId, TABLE_MIN_WIDTH } from '@/lib/anchors';
import { DEADLINE_SOON_DAYS } from '@/lib/applications-filters';
import { daysUntil, formatDate, formatDateTime, relativeTime, todayInAppTz } from '@/lib/format';
import { type ApplicationListItem, STATUSES } from '@/lib/job-data';
import {
  EXPIRED_LABEL,
  REMOTE_LABEL,
  STALE_LABEL,
  STATUS_BADGE_CLASS,
  STATUS_LABEL,
} from '@/lib/labels';
import { useMediaQuery } from '@/lib/use-media-query';
import { cn } from '@/lib/utils';

type Props = {
  applications: ApplicationListItem[];
  // Request time from the server, so relative dates match on hydration.
  now: number;
};

// Sorting is client-side over the filtered result (RF05). Expanding opens the
// details row (RF06); several rows can be open at once.
const features = tableFeatures({
  rowExpandingFeature,
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { text: sortFn_text },
});
type Features = typeof features;
type AppRow = Row<Features, ApplicationListItem>;

const helper = createColumnHelper<Features, ApplicationListItem>();

const textCollator = new Intl.Collator('pt-BR', { sensitivity: 'base' });

const compareText = (a: AppRow, b: AppRow, id: string) =>
  textCollator.compare(a.getValue<string>(id), b.getValue<string>(id));

function buildColumns(now: number) {
  const today = todayInAppTz(now);
  return helper.columns([
    helper.display({
      id: 'expand',
      header: () => <span className="sr-only">Detalhes</span>,
      cell: ({ row }) => <ExpandButton row={row} />,
    }),
    helper.accessor('company', {
      header: ({ column }) => <SortHeader column={column} label="Empresa" />,
      sortFn: compareText,
      cell: ({ row }) => <span className="font-medium">{row.original.company}</span>,
    }),
    helper.accessor('title', {
      header: ({ column }) => <SortHeader column={column} label="Cargo" />,
      sortFn: compareText,
    }),
    helper.accessor((app) => STATUSES.indexOf(app.status), {
      id: 'status',
      header: ({ column }) => <SortHeader column={column} label="Status" />,
      sortDescFirst: false,
      cell: ({ row }) => <StatusBadges app={row.original} />,
    }),
    // undefined sorts last in both directions.
    helper.accessor((app) => app.deadline ?? undefined, {
      id: 'deadline',
      header: ({ column }) => <SortHeader column={column} label="Prazo" />,
      sortFn: 'text',
      sortUndefined: 'last',
      sortDescFirst: false,
      cell: ({ row }) => <Deadline app={row.original} today={today} />,
    }),
    helper.display({
      id: 'remote',
      header: 'Modelo',
      cell: ({ row }) =>
        row.original.remote ? (
          REMOTE_LABEL[row.original.remote]
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    }),
    // ISO timestamps sort as text.
    helper.accessor('lastEventAt', {
      header: ({ column }) => <SortHeader column={column} label="Última atualização" />,
      sortFn: 'text',
      sortDescFirst: true,
      cell: ({ row }) => <LastEvent iso={row.original.lastEventAt} now={now} />,
    }),
    helper.display({
      id: 'link',
      header: () => <span className="sr-only">Link</span>,
      cell: ({ row }) => <JobLink url={row.original.url} />,
    }),
  ]);
}

// With no sorting picked, rows keep the API's default order (RF05).
export function ApplicationsTable({ applications, now }: Props) {
  const columns = useMemo(() => buildColumns(now), [now]);
  const table = useTable({
    features,
    columns,
    data: applications,
    getRowId: (app) => String(app.id),
    getRowCanExpand: () => true,
  });
  const rows = table.getRowModel().rows;
  const today = todayInAppTz(now);
  // The details load on mount, so they mount only in the visible layout.
  const isTable = useMediaQuery(TABLE_MIN_WIDTH);
  const columnCount = table.getAllLeafColumns().length;

  return (
    <>
      <div className="hidden rounded-lg border md:block">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header) => (
                  <TableHead key={header.id} aria-sort={ariaSort(header.column.getIsSorted())}>
                    {header.isPlaceholder ? null : <FlexRender header={header} />}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>{rows.map((row) => renderRow(row, isTable, columnCount))}</TableBody>
        </Table>
      </div>

      <ul className="grid gap-2 md:hidden">
        {rows.map((row) => (
          <ApplicationCard
            key={row.id}
            row={row}
            now={now}
            today={today}
            showDetail={!isTable && row.getIsExpanded()}
          />
        ))}
      </ul>
    </>
  );
}

// A click anywhere on the row toggles it; buttons and links inside stop it.
function renderRow(row: AppRow, isTable: boolean, columnCount: number) {
  const expanded = row.getIsExpanded();
  return (
    <Fragment key={row.id}>
      <TableRow
        id={rowAnchorId(row.original.id)}
        onClick={() => {
          // Ending a text selection (copying a title) is not a toggle.
          if (window.getSelection()?.toString()) return;
          row.toggleExpanded();
        }}
        className="cursor-pointer scroll-mt-20 target:bg-amber-500/10"
      >
        {row.getAllCells().map((cell) => (
          <TableCell key={cell.id}>
            <FlexRender cell={cell} />
          </TableCell>
        ))}
      </TableRow>
      {expanded && isTable && (
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={columnCount} className="p-4 whitespace-normal">
            <ApplicationDetail id={row.original.id} />
          </TableCell>
        </TableRow>
      )}
    </Fragment>
  );
}

function ExpandButton({ row }: { row: AppRow }) {
  const expanded = row.getIsExpanded();
  return (
    <button
      type="button"
      aria-expanded={expanded}
      aria-label={expanded ? 'Ocultar detalhes' : 'Mostrar detalhes'}
      onClick={(event: MouseEvent) => {
        event.stopPropagation();
        row.toggleExpanded();
      }}
      className="rounded p-0.5 text-muted-foreground hover:text-foreground"
    >
      <ChevronDown className={cn('size-4 transition-transform', expanded && 'rotate-180')} />
    </button>
  );
}

function ApplicationCard({
  row,
  now,
  today,
  showDetail,
}: {
  row: AppRow;
  now: number;
  today: string;
  showDetail: boolean;
}) {
  const app = row.original;
  return (
    <li
      id={cardAnchorId(app.id)}
      className="grid scroll-mt-20 gap-2 rounded-lg border p-3 target:bg-amber-500/10"
    >
      <div className="flex items-start gap-3">
        <div className="grid min-w-0 flex-1 gap-0.5">
          <span className="truncate font-medium">{app.title}</span>
          <span className="truncate text-sm text-muted-foreground">{app.company}</span>
        </div>
        <JobLink url={app.url} />
        <ExpandButton row={row} />
      </div>
      <StatusBadges app={app} />
      <dl className="grid grid-cols-3 gap-2 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Prazo</dt>
          <dd>
            <Deadline app={app} today={today} />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Modelo</dt>
          <dd>{app.remote ? REMOTE_LABEL[app.remote] : '—'}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Atualização</dt>
          <dd>
            <LastEvent iso={app.lastEventAt} now={now} />
          </dd>
        </div>
      </dl>
      {showDetail && (
        <div className="border-t pt-3">
          <ApplicationDetail id={app.id} />
        </div>
      )}
    </li>
  );
}

function SortHeader<TValue>({
  column,
  label,
}: {
  column: Column<Features, ApplicationListItem, TValue>;
  label: string;
}) {
  const sorted = column.getIsSorted();
  const Icon = sorted === 'asc' ? ArrowUp : sorted === 'desc' ? ArrowDown : ArrowUpDown;
  return (
    <button
      type="button"
      onClick={column.getToggleSortingHandler()}
      className="-ml-1 inline-flex items-center gap-1 rounded px-1 hover:text-foreground"
    >
      {label}
      <Icon className={cn('size-3.5', !sorted && 'text-muted-foreground/60')} aria-hidden />
    </button>
  );
}

function ariaSort(sorted: false | 'asc' | 'desc') {
  if (sorted === 'asc') return 'ascending';
  if (sorted === 'desc') return 'descending';
  return undefined;
}

function StatusBadges({ app }: { app: ApplicationListItem }) {
  return (
    <div className="flex flex-wrap gap-1">
      <Badge className={STATUS_BADGE_CLASS[app.status]}>{STATUS_LABEL[app.status]}</Badge>
      {app.stale && <Badge variant="outline">{STALE_LABEL}</Badge>}
      {app.expired && <Badge variant="destructive">{EXPIRED_LABEL}</Badge>}
    </div>
  );
}

// The deadline only matters before applying, so only saved ones are highlighted.
function Deadline({ app, today }: { app: ApplicationListItem; today: string }) {
  if (!app.deadline) return <span className="text-muted-foreground">—</span>;
  const days = daysUntil(app.deadline, today);
  const highlight =
    app.status === 'saved' &&
    (days < 0
      ? 'text-destructive'
      : days <= DEADLINE_SOON_DAYS
        ? 'text-amber-600 dark:text-amber-400'
        : '');
  return (
    <time dateTime={app.deadline} className={cn(highlight, highlight && 'font-medium')}>
      {formatDate(app.deadline)}
    </time>
  );
}

function LastEvent({ iso, now }: { iso: string; now: number }) {
  return (
    <time dateTime={iso} title={formatDateTime(iso)} className="text-muted-foreground">
      {relativeTime(new Date(iso).getTime(), now)}
    </time>
  );
}

function JobLink({ url }: { url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Abrir vaga"
      onClick={(event) => event.stopPropagation()}
      className="text-muted-foreground hover:text-foreground"
    >
      <ExternalLink className="size-4" />
    </a>
  );
}
