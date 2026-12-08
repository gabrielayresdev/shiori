'use client';

import { type KeyboardEvent, type PointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityDayList } from '@/components/activity-day';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ACTIVITY_LEVEL_CLASS,
  type ActivityDay,
  type ActivitySummary,
  activityLevel,
  buildWeeks,
  dayTooltip,
  monthLabels,
  activitiesLabel,
} from '@/lib/activity';
import { cn } from '@/lib/utils';

const CELL = 11;
const GAP = 3;
const STEP = CELL + GAP;
// Sunday is row 0.
const WEEKDAY_LABELS = ['', 'Seg', '', 'Qua', '', 'Sex', ''];

type Hover = { day: ActivityDay; x: number; y: number; align: 'start' | 'center' | 'end' };

// RF10: one square per day, a column per week, like GitHub's contribution chart.
export function ActivityChart({ summary }: { summary: ActivitySummary }) {
  const weeks = useMemo(() => buildWeeks(summary), [summary]);
  const days = useMemo(
    () => weeks.flat().filter((day): day is ActivityDay => day !== null),
    [weeks],
  );
  const months = useMemo(() => monthLabels(weeks), [weeks]);
  const total = summary.days.reduce((sum, day) => sum + day.count, 0);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  // Roving tabindex: one cell is in the tab order, arrows move between cells.
  const [focusIndex, setFocusIndex] = useState(days.length - 1);
  // Clamped: a refresh can shorten `days` (the window moves a week on Sunday).
  const tabbable = Math.min(focusIndex, days.length - 1);
  const selectedDay = days.find((day) => day.date === selected) ?? null;

  // Opens on the most recent weeks when the chart scrolls (mobile).
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);

  const showTooltip = (day: ActivityDay, cell: HTMLElement) => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const box = wrapper.getBoundingClientRect();
    const rect = cell.getBoundingClientRect();
    const x = rect.left - box.left + rect.width / 2;
    // Keeps the tooltip inside the wrapper near its edges.
    const align = x < 90 ? 'start' : x > box.width - 90 ? 'end' : 'center';
    setHover({ day, x, y: rect.top - box.top, align });
  };

  const select = (day: ActivityDay) =>
    setSelected(day.count === 0 || day.date === selected ? null : day.date);

  // A mouse tooltip goes away on scroll. A keyboard one follows its cell:
  // arrowing past the visible edge scrolls the container.
  const onScroll = () => {
    const cell = document.activeElement;
    if (cell instanceof HTMLButtonElement && cell.matches(':focus-visible') && cell.dataset.index) {
      const day = days[Number(cell.dataset.index)];
      if (day) return showTooltip(day, cell);
    }
    setHover(null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const delta = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    const next = Math.min(Math.max(index + delta, 0), days.length - 1);
    setFocusIndex(next);
    scrollRef.current?.querySelector<HTMLButtonElement>(`[data-index="${next}"]`)?.focus();
  };

  return (
    <Card className="h-full">
      <CardHeader className="flex items-baseline justify-between gap-4">
        <CardTitle>Atividade</CardTitle>
        <p className="t-small text-muted-foreground">{activitiesLabel(total)} no último ano</p>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div ref={wrapperRef} className="relative grid gap-2">
          <div ref={scrollRef} className="overflow-x-auto pb-1" onScroll={onScroll}>
            <div className="flex w-max gap-2 text-[10px] leading-none text-muted-foreground">
              <div
                aria-hidden
                className="grid"
                style={{ gridTemplateRows: `${CELL}px repeat(7, ${CELL}px)`, rowGap: GAP }}
              >
                <span />
                {WEEKDAY_LABELS.map((label, i) => (
                  <span key={i} className="flex items-center">
                    {label}
                  </span>
                ))}
              </div>
              <div className="grid" style={{ rowGap: GAP }}>
                <div aria-hidden className="relative" style={{ height: CELL }}>
                  {months.map(({ column, label }) => (
                    <span key={column} className="absolute top-0" style={{ left: column * STEP }}>
                      {label}
                    </span>
                  ))}
                </div>
                <div
                  role="group"
                  aria-label="Atividade por dia"
                  className="grid grid-flow-col"
                  style={{
                    gridTemplateRows: `repeat(7, ${CELL}px)`,
                    gridAutoColumns: `${CELL}px`,
                    gap: GAP,
                  }}
                >
                  {days.map((day, index) => (
                    <button
                      key={day.date}
                      type="button"
                      data-index={index}
                      tabIndex={index === tabbable ? 0 : -1}
                      aria-label={dayTooltip(day)}
                      aria-pressed={day.date === selected}
                      className={cn(
                        'rounded-[2px] outline-offset-1 focus-visible:outline-2 focus-visible:outline-ring',
                        ACTIVITY_LEVEL_CLASS[activityLevel(day.count)],
                        day.date === selected && 'outline-2 outline-shu',
                      )}
                      onPointerEnter={(event: PointerEvent<HTMLButtonElement>) => {
                        if (event.pointerType === 'mouse') showTooltip(day, event.currentTarget);
                      }}
                      onPointerLeave={() => setHover(null)}
                      onFocus={(event) => {
                        setFocusIndex(index);
                        if (event.currentTarget.matches(':focus-visible')) {
                          showTooltip(day, event.currentTarget);
                        }
                      }}
                      onBlur={() => setHover(null)}
                      onKeyDown={(event) => onKeyDown(event, index)}
                      onClick={() => select(day)}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div
            aria-hidden
            className="flex items-center justify-end gap-1 text-[10px] text-muted-foreground"
          >
            <span className="mr-1">Menos</span>
            {ACTIVITY_LEVEL_CLASS.map((className) => (
              <span
                key={className}
                className={cn('rounded-[2px]', className)}
                style={{ width: CELL, height: CELL }}
              />
            ))}
            <span className="ml-1">Mais</span>
          </div>
          {hover && (
            <div
              role="tooltip"
              className="pointer-events-none absolute z-10 rounded-md bg-foreground px-2 py-1 text-xs whitespace-nowrap text-background shadow"
              style={{
                left: hover.x,
                top: hover.y - 6,
                transform: `translate(${
                  { start: '-12px', center: '-50%', end: 'calc(-100% + 12px)' }[hover.align]
                }, -100%)`,
              }}
            >
              {dayTooltip(hover.day)}
            </div>
          )}
        </div>
        {selectedDay && (
          // Keyed by the count too: a status change that refreshes the summary
          // reloads the open list, so it never disagrees with its header.
          <ActivityDayList
            key={`${selectedDay.date}:${selectedDay.count}`}
            date={selectedDay.date}
            count={selectedDay.count}
          />
        )}
      </CardContent>
    </Card>
  );
}
