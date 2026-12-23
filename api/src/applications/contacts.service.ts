import { Injectable } from '@nestjs/common';
import {
  ApplicationNotFoundError,
  ContactNotFoundError,
  InvalidContactError,
} from '../common/errors.js';
import { type Prisma, PrismaClient } from '../generated/prisma/client.js';
import { type CreateContact, hasIdentity, type UpdateContact } from './contacts.schema.js';

// Fields sent to the frontend (GET /applications/:id `contacts` and the
// responses below).
export const CONTACT_SELECT = {
  id: true,
  name: true,
  role: true,
  email: true,
  linkedinUrl: true,
  notes: true,
  createdAt: true,
} satisfies Prisma.ContactSelect;

// RF12. Contacts have no user_id: every query goes through the owning
// application, so another user's contact answers 404 as if it didn't exist.
// Changing contacts is not a status change: no event, last_event_at untouched.
@Injectable()
export class ContactsService {
  constructor(private readonly prisma: PrismaClient) {}

  async create(userId: string, applicationId: number, body: CreateContact) {
    return this.prisma.$transaction(async (tx) => {
      const app = await tx.application.findFirst({
        where: { id: applicationId, userId },
        select: { id: true },
      });
      if (!app) throw new ApplicationNotFoundError(`application ${applicationId} not found`);
      return tx.contact.create({ data: { ...body, applicationId }, select: CONTACT_SELECT });
    });
  }

  async update(userId: string, id: number, patch: UpdateContact) {
    return this.prisma.$transaction(async (tx) => {
      const where = { id, application: { userId } };
      const row = await tx.contact.findFirst({ where, select: CONTACT_SELECT });
      if (!row) throw new ContactNotFoundError(`contact ${id} not found`);
      const merged = { ...row, ...definedOnly(patch) };
      if (!hasIdentity(merged)) throw new InvalidContactError(`contact ${id} would be empty`);
      // Undefined fields are left as they are by Prisma.
      return tx.contact.update({ where: { id }, data: patch, select: CONTACT_SELECT });
    });
  }

  async remove(userId: string, id: number) {
    const { count } = await this.prisma.contact.deleteMany({
      where: { id, application: { userId } },
    });
    if (count === 0) throw new ContactNotFoundError(`contact ${id} not found`);
  }
}

function definedOnly<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>;
}
