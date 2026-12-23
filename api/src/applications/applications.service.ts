import { Injectable } from '@nestjs/common';
import {
  ApplicationNotFoundError,
  DuplicateApplicationError,
  EventNotFoundError,
  InvalidAssignmentError,
  InvalidTransitionError,
} from '../common/errors.js';
import { type ActorType, Prisma, PrismaClient } from '../generated/prisma/client.js';
import { assignVariants } from '../experiments/assignments.js';
import type { TransitionAssignments } from '../experiments/experiments.schema.js';
import { experimentsForApplication } from '../experiments/experiments.service.js';
import { JobSourceResolver } from '../job-sources/job-source.resolver.js';
import {
  MANUAL_DECISIONS,
  type Status,
  STEP_STATUSES,
  TRANSITIONS,
} from './application.constants.js';
import type {
  CreateApplication,
  ListApplicationsQuery,
  UpdateApplication,
  UpdateEventDue,
} from './applications.schema.js';
import { CONTACT_SELECT } from './contacts.service.js';
import { insertEvent } from './events.js';
import { addDays, flaggedWhere, flags, todayInAppTz } from './stale.js';

@Injectable()
export class ApplicationsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly resolver: JobSourceResolver,
  ) {}

  async findDuplicateId(userId: string, source: string, externalId: string) {
    const existing = await this.prisma.application.findUnique({
      where: { userId_source_externalId: { userId, source, externalId } },
      select: { id: true },
    });
    return existing?.id ?? null;
  }

  // Creating a row with the default 'saved' status is not a status change, so
  // it does not go through transition(); the initial event has no from status.
  // RF17: the MCP server passes its own actor; that initial event is what
  // marks the job as saved by AI (savedByAi in list()).
  async create(
    userId: string,
    body: CreateApplication,
    actor: Actor = { type: 'user', name: userId },
  ) {
    const { rawText, deadline, contacts, ...fields } = body;
    const { url, source, externalId } = this.resolver.resolve(body.url);
    // The same clock as transition(), so the timeline order never mixes the
    // API's and the DB's clocks.
    const now = new Date();
    try {
      return await this.prisma.$transaction(async (tx) => {
        const application = await tx.application.create({
          data: {
            ...fields,
            url: url.href,
            userId,
            source,
            externalId,
            deadline: fromDateString(deadline),
            raw: rawText ? { text: rawText } : Prisma.DbNull,
            lastEventAt: now,
            createdAt: now,
            // RF12: the contacts reviewed in the import form.
            ...(contacts.length > 0 && { contacts: { create: contacts } }),
          },
          select: { id: true },
        });
        await insertEvent(tx, {
          applicationId: application.id,
          fromStatus: null,
          toStatus: 'saved',
          actorType: actor.type,
          actorName: actor.name,
          metadata: { source },
          createdAt: now,
        });
        return application;
      });
    } catch (error) {
      // The /extract check can't prevent a race; the unique key settles it.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const id = await this.findDuplicateId(userId, source, externalId);
        if (id !== null) throw new DuplicateApplicationError(id);
      }
      throw error;
    }
  }

  // RF05 list with the RF08 flags. Filters run in the query; the default
  // order (status groups) runs here, since orderBy can't express it.
  async list(userId: string, query: ListApplicationsQuery) {
    const now = new Date();
    const and: Prisma.ApplicationWhereInput[] = [{ userId }];
    if (query.status.length > 0) and.push({ status: { in: query.status } });
    if (query.hideStale) and.push({ NOT: flaggedWhere(now) });
    if (query.deadlineWithin !== undefined) {
      const today = todayInAppTz(now);
      const ids = await this.dueWithinIds(userId, today, addDays(today, query.deadlineWithin));
      and.push({ id: { in: ids } });
    }
    if (query.q.length > 0) and.push({ id: { in: await this.searchIds(userId, query.q) } });

    const rows = await this.prisma.application.findMany({
      where: { AND: and },
      select: {
        id: true,
        company: true,
        title: true,
        status: true,
        deadline: true,
        remote: true,
        url: true,
        lastEventAt: true,
        // RF17: the initial event (no from status) written by the MCP server.
        _count: { select: { events: { where: SAVED_BY_AI_EVENT } } },
        // RF18: the latest event, whose date is the current step's.
        events: {
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 1,
          select: { dueDate: true, dueTime: true },
        },
      },
    });

    const applications = rows.sort(compareDefault).map(({ events, _count, ...row }) => ({
      ...row,
      deadline: toDateString(row.deadline),
      step: stepOf(row.status, events[0]),
      savedByAi: _count.events > 0,
      ...flags(row, now),
    }));
    return { applications };
  }

  // RF05 search: ids of the user's applications where every term matches
  // (case-insensitive substring) the company, title, location, notes or a
  // stack item. Raw SQL because Prisma can't do a substring match on an array.
  private async searchIds(userId: string, terms: string[]): Promise<number[]> {
    const conditions = terms.map((term) => {
      const pattern = `%${term.replace(/[\\%_]/g, '\\$&')}%`;
      return Prisma.sql`(
        company ILIKE ${pattern} OR title ILIKE ${pattern}
        OR location ILIKE ${pattern} OR notes ILIKE ${pattern}
        OR EXISTS (SELECT 1 FROM unnest(stack) AS item WHERE item ILIKE ${pattern})
      )`;
    });
    const rows = await this.prisma.$queryRaw<{ id: number }[]>`
      SELECT id FROM applications
      WHERE user_id = ${userId} AND ${Prisma.join(conditions, ' AND ')}
    `;
    return rows.map((row) => row.id);
  }

  // RF18: ids of the user's applications whose shown deadline (the job
  // deadline for saved, the latest event's date for the step statuses) is in
  // [from, to]. Raw SQL because Prisma can't filter by the latest event.
  // Dates go as YYYY-MM-DD strings: casting a timestamp to date would depend
  // on the DB session's time zone.
  private async dueWithinIds(userId: string, fromDay: Date, toDay: Date): Promise<number[]> {
    const from = toDateString(fromDay);
    const to = toDateString(toDay);
    const rows = await this.prisma.$queryRaw<{ id: number }[]>`
      SELECT a.id FROM applications a
      LEFT JOIN LATERAL (
        SELECT e.due_date FROM events e
        WHERE e.application_id = a.id
        ORDER BY e.created_at DESC, e.id DESC
        LIMIT 1
      ) last ON true
      WHERE a.user_id = ${userId} AND (
        (a.status = 'saved' AND a.deadline BETWEEN ${from}::date AND ${to}::date)
        OR (a.status IN (${Prisma.join([...STEP_STATUSES])})
          AND last.due_date BETWEEN ${from}::date AND ${to}::date)
      )
    `;
    return rows.map((row) => row.id);
  }

  // RF06: details, the saved job text and the timeline, newest event first.
  // RF12: the contacts, oldest first.
  async findOne(userId: string, id: number) {
    const now = new Date();
    const row = await this.prisma.application.findFirst({
      where: { id, userId },
      select: {
        id: true,
        company: true,
        title: true,
        status: true,
        seniority: true,
        contract: true,
        location: true,
        remote: true,
        stack: true,
        deadline: true,
        appliedAt: true,
        notes: true,
        url: true,
        raw: true,
        createdAt: true,
        lastEventAt: true,
        events: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: EVENT_SELECT },
        contacts: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: CONTACT_SELECT },
      },
    });
    if (!row) throw new ApplicationNotFoundError(`application ${id} not found`);

    const { raw, events, contacts, ...fields } = row;
    const experiments = await experimentsForApplication(this.prisma, userId, id);
    return {
      application: {
        ...fields,
        deadline: toDateString(row.deadline),
        appliedAt: toDateString(row.appliedAt),
        rawText: rawTextOf(raw),
        ...flags(row, now),
      },
      events: events.map(formatEvent),
      contacts,
      experiments,
    };
  }

  // RF18: sets or clears a step's date. Not a status change: it writes no
  // event and never touches status or last_event_at, so the chart, the last
  // update and the stale flag stay as they were. Last write wins. The initial
  // event (no from status) is excluded: its date is the job deadline.
  async updateEventDue(userId: string, appId: number, eventId: number, body: UpdateEventDue) {
    const dueDate = fromDateString(body.dueDate);
    const { count } = await this.prisma.event.updateMany({
      where: {
        id: eventId,
        applicationId: appId,
        fromStatus: { not: null },
        application: { userId },
      },
      data: { dueDate, dueTime: dueDate ? fromTimeString(body.dueTime ?? null) : null },
    });
    if (count === 0) {
      const owned = await this.prisma.application.count({ where: { id: appId, userId } });
      if (owned === 0) throw new ApplicationNotFoundError(`application ${appId} not found`);
      throw new EventNotFoundError(`event ${eventId} not found in application ${appId}`);
    }
    const event = await this.prisma.event.findUniqueOrThrow({
      where: { id: eventId },
      select: EVENT_SELECT,
    });
    return { event: formatEvent(event) };
  }

  // RF18: edits the job deadline only (the schema is strict); never status or
  // last_event_at.
  async updateDeadline(userId: string, id: number, body: UpdateApplication) {
    const { count } = await this.prisma.application.updateMany({
      where: { id, userId },
      data: { deadline: fromDateString(body.deadline) },
    });
    if (count === 0) throw new ApplicationNotFoundError(`application ${id} not found`);
    return { application: { id, deadline: body.deadline } };
  }

  // RF15: deletes for good. Events, contacts and experiment assignments go with it
  // (on delete cascade); scoped to the owner, so another user's id is a 404.
  async remove(userId: string, id: number) {
    const { count } = await this.prisma.application.deleteMany({ where: { id, userId } });
    if (count === 0) throw new ApplicationNotFoundError(`application ${id} not found`);
  }

  // The only way to change an application's status (PRD §9). Validates against
  // TRANSITIONS, protects the user's rejected/offer from automations, and
  // writes status, last_event_at, applied_at and the event in one transaction.
  // opts.userId scopes the lookup to the owner; null is only for system actors
  // that already hold a trusted id, and must be passed explicitly.
  async transition(
    appId: number,
    to: Status,
    actor: Actor,
    opts: {
      note?: string;
      metadata?: Prisma.InputJsonValue;
      // RF14: variants chosen in this change. Needs the owner's userId.
      assignments?: TransitionAssignments;
      // RF18: date (YYYY-MM-DD) and time (HH:MM) of the step; time needs date.
      dueDate?: string;
      dueTime?: string;
      userId: string | null;
    },
  ) {
    if (opts.assignments?.length && opts.userId === null) {
      throw new InvalidAssignmentError('assignments need the owner userId');
    }
    return this.prisma.$transaction(async (tx) => {
      const app = await tx.application.findFirst({
        where: opts.userId === null ? { id: appId } : { id: appId, userId: opts.userId },
        select: { status: true, lastEventAt: true },
      });
      if (!app) throw new ApplicationNotFoundError(`application ${appId} not found`);
      const from = app.status as Status;

      if (!TRANSITIONS[from].includes(to)) {
        throw new InvalidTransitionError(`${from} -> ${to} is not allowed`);
      }

      if (actor.type !== 'user' && MANUAL_DECISIONS.includes(from)) {
        const setBy = await tx.event.findFirst({
          where: { applicationId: appId, toStatus: from },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: { actorType: true },
        });
        if (setBy?.actorType === 'user') {
          throw new InvalidTransitionError(
            `${from} was set by the user; ${actor.type} can't leave it`,
          );
        }
      }

      // One instant for both, so the list's last update matches the timeline.
      const now = new Date();
      // Conditioned on what was read above: a concurrent transition (double
      // click, two tabs) leaves this one with nothing to update. lastEventAt
      // covers interview -> interview, where the status stays the same.
      const { count } = await tx.application.updateMany({
        where: { id: appId, status: from, lastEventAt: app.lastEventAt },
        data: {
          status: to,
          lastEventAt: now,
          ...(to === 'applied' ? { appliedAt: todayInAppTz(now) } : {}),
        },
      });
      if (count === 0) throw new InvalidTransitionError(`${from} changed before ${from} -> ${to}`);

      const event = await insertEvent(tx, {
        applicationId: appId,
        fromStatus: from,
        toStatus: to,
        actorType: actor.type,
        actorName: actor.name,
        note: opts.note,
        metadata: opts.metadata,
        dueDate: fromDateString(opts.dueDate ?? null) ?? undefined,
        dueTime: opts.dueDate ? (fromTimeString(opts.dueTime ?? null) ?? undefined) : undefined,
        createdAt: now,
      });
      if (opts.assignments?.length && opts.userId !== null) {
        await assignVariants(tx, {
          userId: opts.userId,
          applicationId: appId,
          from,
          to,
          assignments: opts.assignments,
        });
      }
      return formatEvent(event);
    });
  }
}

export type Actor = { type: ActorType; name: string };

// RF17: "saved by AI" has no column; it is the initial event's actor.
const SAVED_BY_AI_EVENT = { fromStatus: null, actorType: 'mcp' } satisfies Prisma.EventWhereInput;

// Timeline fields sent to the frontend; metadata stays internal. transition()
// returns the same fields.
const EVENT_SELECT = {
  id: true,
  fromStatus: true,
  toStatus: true,
  actorType: true,
  actorName: true,
  note: true,
  createdAt: true,
  dueDate: true,
  dueTime: true,
} satisfies Prisma.EventSelect;

type EventRow = Prisma.EventGetPayload<{ select: typeof EVENT_SELECT }>;

// The timeline shape: EVENT_SELECT's fields, with the step date and time as
// strings. Picks the fields, so a full row (transition()) leaks no metadata.
function formatEvent(event: EventRow) {
  return {
    id: event.id,
    fromStatus: event.fromStatus,
    toStatus: event.toStatus,
    actorType: event.actorType,
    actorName: event.actorName,
    note: event.note,
    createdAt: event.createdAt,
    dueDate: toDateString(event.dueDate),
    dueTime: toTimeString(event.dueTime),
  };
}

// RF18: the shown step date of an active application: its latest event's.
function stepOf(
  status: string,
  latest: { dueDate: Date | null; dueTime: Date | null } | undefined,
): { date: string; time: string | null } | null {
  if (!(STEP_STATUSES as readonly string[]).includes(status) || !latest?.dueDate) return null;
  return { date: toDateString(latest.dueDate)!, time: toTimeString(latest.dueTime) };
}

// A `@db.Date` value as YYYY-MM-DD.
function toDateString(date: Date | null): string | null {
  return date ? date.toISOString().slice(0, 10) : null;
}

// YYYY-MM-DD as the UTC midnight Date Prisma uses for `@db.Date`.
function fromDateString(date: string | null): Date | null {
  return date ? new Date(`${date}T00:00:00Z`) : null;
}

// A `@db.Time` value (Prisma reads it as 1970-01-01T…Z) as HH:MM.
function toTimeString(time: Date | null): string | null {
  return time ? time.toISOString().slice(11, 16) : null;
}

// HH:MM as the Date Prisma writes to a `@db.Time` column.
function fromTimeString(time: string | null): Date | null {
  return time ? new Date(`1970-01-01T${time}:00Z`) : null;
}

// raw is { text } (see create); anything else reads as no text.
function rawTextOf(raw: Prisma.JsonValue): string | null {
  if (raw && typeof raw === 'object' && !Array.isArray(raw) && typeof raw.text === 'string') {
    return raw.text;
  }
  return null;
}

type Sortable = { id: number; status: string; deadline: Date | null; lastEventAt: Date };

// saved first, then the active statuses, then rejected.
function group(status: string): number {
  if (status === 'saved') return 0;
  if (status === 'rejected') return 2;
  return 1;
}

// saved: nearest deadline first, no deadline last. Active: the longest
// without an event first. rejected: the most recent first. Ties: newest id.
function compareDefault(a: Sortable, b: Sortable): number {
  const byGroup = group(a.status) - group(b.status);
  if (byGroup !== 0) return byGroup;
  let byField: number;
  if (a.status === 'saved') {
    const da = a.deadline?.getTime() ?? Infinity;
    const db = b.deadline?.getTime() ?? Infinity;
    byField = da === db ? 0 : da < db ? -1 : 1;
  } else if (a.status === 'rejected') {
    byField = b.lastEventAt.getTime() - a.lastEventAt.getTime();
  } else {
    byField = a.lastEventAt.getTime() - b.lastEventAt.getTime();
  }
  return byField !== 0 ? byField : b.id - a.id;
}
