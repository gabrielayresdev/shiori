import type { ActorType, Prisma } from '../generated/prisma/client.js';
import type { Status } from './application.constants.js';

export type NewEvent = {
  applicationId: number;
  fromStatus: Status | null;
  toStatus: Status;
  actorType: ActorType;
  actorName: string;
  // Portuguese: shown to the user in the timeline.
  note?: string;
  metadata?: Prisma.InputJsonValue;
  // RF18: step date and time (`@db.Date` / `@db.Time` shapes); time needs date.
  dueDate?: Date;
  dueTime?: Date;
  // Defaults to now(); transition() passes the instant it wrote to last_event_at.
  createdAt?: Date;
};

// Inserts a timeline event inside the caller's transaction. Used by the
// initial event on create and by transition(). It never touches
// applications.status or last_event_at.
export function insertEvent(tx: Prisma.TransactionClient, event: NewEvent) {
  return tx.event.create({ data: event });
}
