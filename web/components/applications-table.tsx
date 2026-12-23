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
import { ArrowDown, ArrowUp, ArrowUpDown, Bot, ChevronRight, ExternalLink } from 'lucide-react';
import { Fragment, type MouseEvent, useMemo } from 'react';
import { ApplicationDetail } from '@/components/application-detail';
import { Ribbon } from '@/components/ribbon';
import { FlagPill, StatusPill } from '@/components/status-pill';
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
import { daysUntil, formatDateTime, formatDue, relativeTime, todayInAppTz } from '@/lib/format';
import { type ApplicationListItem, type Due, STATUSES, shownDeadline } from '@/lib/job-data';
import { REMOTE_LABEL, SAVED_BY_AI_LABEL } from '@/lib/labels';
import { useCollapse } from '@/lib/use-collapse';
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

// Long company names and titles wrap (even a single long word) instead of
// widening the table, so the job link stays in view without scrolling sideways.
const WRAPPING_COLUMNS = new Set(['company', 'title']);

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
      cell: ({ row }) => (
        <span className="font-medium">
          {row.original.company}
          {row.original.savedByAi && <SavedByAiIcon />}
        </span>
      ),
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
    // RF18: by the shown deadline (job deadline or step date), then time; no
    // time sorts before a time. undefined sorts last in both directions.
    helper.accessor((app) => dueSortKey(shownDeadline(app)), {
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
    // A router.refresh() brings new data: keep the open row and its unsaved text.
    autoResetExpanded: false,
  });
  const rows = table.getRowModel().rows;
  const today = todayInAppTz(now);
  // The details load on mount, so they mount only in the visible layout.
  const isTable = useMediaQuery(TABLE_MIN_WIDTH);
  const columnCount = table.getAllLeafColumns().length;

  return (
    <>
      <div className="hidden overflow-hidden rounded-xl border bg-card md:block">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id} className="hover:bg-transparent">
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
        className={cn(
          'cursor-pointer scroll-mt-20 target:bg-primary-soft',
          expanded && 'border-b-0 bg-sunken hover:bg-sunken',
        )}
      >
        {row.getAllCells().map((cell, index) => (
          <TableCell
            key={cell.id}
            className={cn(
              index === 0 && 'relative w-10 pr-0',
              WRAPPING_COLUMNS.has(cell.column.id) &&
                'min-w-32 py-2 whitespace-normal wrap-anywhere',
            )}
          >
            {/* The ribbon marks the open row. */}
            {index === 0 && expanded && <Ribbon className="left-0" />}
            <FlexRender cell={cell} />
          </TableCell>
        ))}
      </TableRow>
      {isTable && <DetailRow id={row.original.id} open={expanded} columnCount={columnCount} />}
    </Fragment>
  );
}

// The details row slides open and closed; it stays mounted while closing.
function DetailRow({ id, open, columnCount }: { id: number; open: boolean; columnCount: number }) {
  const { mounted, outerProps } = useCollapse(open);
  if (!mounted) return null;
  return (
    <TableRow className="bg-sunken hover:bg-sunken">
      <TableCell colSpan={columnCount} className="h-auto p-0 whitespace-normal">
        <div {...outerProps}>
          <div className="px-6 pt-2 pb-6 pl-[3.25rem]">
            <ApplicationDetail id={id} />
          </div>
        </div>
      </TableCell>
    </TableRow>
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
      className="rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
    >
      <ChevronRight className={cn('size-4 transition-transform', expanded && 'rotate-90')} />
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
      className="relative grid scroll-mt-20 gap-2 rounded-xl border bg-card p-3 target:bg-primary-soft"
    >
      {row.getIsExpanded() && <Ribbon className="left-3" />}
      <div className="flex items-start gap-3">
        <div className="grid min-w-0 flex-1 gap-0.5">
          <span className="truncate font-medium">{app.title}</span>
          <span className="truncate t-small text-muted-foreground">
            {app.company}
            {app.savedByAi && <SavedByAiIcon />}
          </span>
        </div>
        <JobLink url={app.url} />
        <ExpandButton row={row} />
      </div>
      <StatusBadges app={app} />
      <dl className="grid grid-cols-3 gap-2 t-small">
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
      <CardDetail id={app.id} open={showDetail} />
    </li>
  );
}

function CardDetail({ id, open }: { id: number; open: boolean }) {
  const { mounted, outerProps } = useCollapse(open);
  if (!mounted) return null;
  return (
    // Negative margin cancels the card's grid gap while closed.
    <div {...outerProps} className="-mt-2">
      <div className="pt-2">
        <div className="border-t pt-3">
          <ApplicationDetail id={id} />
        </div>
      </div>
    </div>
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
  // The sorted column's header turns to full ink.
  return (
    <button
      type="button"
      onClick={column.getToggleSortingHandler()}
      className={cn(
        '-ml-1 inline-flex items-center gap-1 rounded-sm px-1 hover:text-foreground',
        sorted && 'font-medium text-foreground',
      )}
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
    <div className="flex flex-wrap items-center gap-1.5">
      <StatusPill status={app.status} />
      {app.stale && <FlagPill flag="stale" />}
      {app.expired && <FlagPill flag="expired" />}
    </div>
  );
}

function dueSortKey(due: Due | null): string | undefined {
  return due ? `${due.date}T${due.time ?? ''}` : undefined;
}

// RF18: the job deadline for saved, the current step's date for the active
// statuses. "Soon" is highlighted for any status; past is red only for saved
// (expired), and dimmed for the others.
function Deadline({ app, today }: { app: ApplicationListItem; today: string }) {
  const due = shownDeadline(app);
  if (!due) return <span className="text-muted-foreground">—</span>;
  const days = daysUntil(due.date, today);
  const highlight =
    days < 0
      ? app.status === 'saved'
        ? 'text-shu-text font-medium'
        : 'text-muted-foreground'
      : days <= DEADLINE_SOON_DAYS
        ? 'text-status-interview-foreground font-medium'
        : '';
  return (
    <time
      dateTime={due.time ? `${due.date}T${due.time}` : due.date}
      className={cn('num', highlight)}
    >
      {formatDue(due.date, due.time)}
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
      className="inline-flex rounded-sm p-1 text-muted-foreground hover:bg-sunken hover:text-foreground"
    >
      <ExternalLink className="size-4" />
    </a>
  );
}

// RF17: the job was saved by an assistant through the MCP server.
function SavedByAiIcon() {
  return (
    <span title={SAVED_BY_AI_LABEL} className="ml-1.5 inline-flex align-[-2px]">
      <Bot aria-hidden className="size-3.5 text-muted-foreground" />
      <span className="sr-only">{SAVED_BY_AI_LABEL}</span>
    </span>
  );
}
