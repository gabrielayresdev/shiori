import { Injectable } from '@nestjs/common';
import { PrismaClient } from '../generated/prisma/client.js';
import type { Status } from '../applications/application.constants.js';
import { addDays, APP_TIME_ZONE, todayInAppTz } from '../applications/stale.js';

// 52 columns of Sunday to Saturday; the last one is the current week.
const WEEKS = 52;

const isoDate = (date: Date) => date.toISOString().slice(0, 10);

type DayRow = {
  id: number;
  createdAt: Date;
  fromStatus: Status;
  toStatus: Status;
  applicationId: number;
  company: string;
  title: string;
};

// RF10. Activity is status changes, plus todos marked done (RF16, by done_at;
// hidden ones still count). The initial event of a saved application (no from
// status) does not count. Days are local dates in APP_TIME_ZONE, computed in
// SQL so the summary and the day list agree.
@Injectable()
export class ActivityService {
  constructor(private readonly prisma: PrismaClient) {}

  async summary(userId: string, now: Date) {
    const today = todayInAppTz(now);
    const from = isoDate(addDays(today, -today.getUTCDay() - (WEEKS - 1) * 7));
    const to = isoDate(today);
    const days = await this.prisma.$queryRaw<{ date: string; count: number }[]>`
      select to_char(d, 'YYYY-MM-DD') as date, count(*)::int as count
      from (
        select (e.created_at at time zone ${APP_TIME_ZONE})::date as d
        from events e join applications a on a.id = e.application_id
        where a.user_id = ${userId} and e.from_status is not null
        union all
        select (t.done_at at time zone ${APP_TIME_ZONE})::date
        from todos t
        where t.user_id = ${userId} and t.done_at is not null
      ) x
      where d between ${from}::date and ${to}::date
      group by d
      order by d`;
    return { from, to, days };
  }

  async day(userId: string, date: string) {
    const todos = this.prisma.$queryRaw<{ id: number; title: string; doneAt: Date }[]>`
      select t.id, t.title, t.done_at as "doneAt"
      from todos t
      where t.user_id = ${userId} and t.done_at is not null
        and (t.done_at at time zone ${APP_TIME_ZONE})::date = ${date}::date
      order by t.done_at desc, t.id desc`;
    const rows = await this.prisma.$queryRaw<DayRow[]>`
      select e.id, e.created_at as "createdAt", e.from_status as "fromStatus",
             e.to_status as "toStatus", a.id as "applicationId", a.company, a.title
      from events e join applications a on a.id = e.application_id
      where a.user_id = ${userId} and e.from_status is not null
        and (e.created_at at time zone ${APP_TIME_ZONE})::date = ${date}::date
      order by e.created_at desc, e.id desc`;
    return {
      events: rows.map(({ applicationId, company, title, ...event }) => ({
        ...event,
        application: { id: applicationId, company, title },
      })),
      todos: await todos,
    };
  }
}
