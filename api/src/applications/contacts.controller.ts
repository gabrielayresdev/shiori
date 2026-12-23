import { Body, Controller, Delete, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { ApplicationIdSchema } from './applications.schema.js';
import {
  ContactIdSchema,
  type CreateContact,
  CreateContactSchema,
  type UpdateContact,
  UpdateContactSchema,
} from './contacts.schema.js';
import { ContactsService } from './contacts.service.js';

// RF12: contacts edited from the application details.
@Controller()
export class ContactsController {
  constructor(private readonly contacts: ContactsService) {}

  @Post('applications/:id/contacts')
  async create(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(ApplicationIdSchema)) id: number,
    @Body(new ZodValidationPipe(CreateContactSchema)) body: CreateContact,
  ) {
    return { contact: await this.contacts.create(session.user.id, id, body) };
  }

  @Patch('contacts/:id')
  async update(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(ContactIdSchema)) id: number,
    @Body(new ZodValidationPipe(UpdateContactSchema)) body: UpdateContact,
  ) {
    return { contact: await this.contacts.update(session.user.id, id, body) };
  }

  @Delete('contacts/:id')
  @HttpCode(204)
  async remove(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(ContactIdSchema)) id: number,
  ) {
    await this.contacts.remove(session.user.id, id);
  }
}
