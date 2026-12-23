import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  ApplicationIdSchema,
  type CreateApplication,
  CreateApplicationSchema,
  EventIdSchema,
  type ListApplicationsQuery,
  ListApplicationsQuerySchema,
  type TransitionBody,
  TransitionSchema,
  type UpdateApplication,
  UpdateApplicationSchema,
  type UpdateEventDue,
  UpdateEventDueSchema,
} from './applications.schema.js';
import { ApplicationsService } from './applications.service.js';

@Controller('applications')
export class ApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  @Get()
  list(
    @Session() session: UserSession,
    @Query(new ZodValidationPipe(ListApplicationsQuerySchema)) query: ListApplicationsQuery,
  ) {
    return this.applications.list(session.user.id, query);
  }

  @Post()
  create(
    @Session() session: UserSession,
    @Body(new ZodValidationPipe(CreateApplicationSchema)) body: CreateApplication,
  ) {
    return this.applications.create(session.user.id, body);
  }

  @Get(':id')
  findOne(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(ApplicationIdSchema)) id: number,
  ) {
    return this.applications.findOne(session.user.id, id);
  }

  // RF18: only the job deadline.
  @Patch(':id')
  updateDeadline(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(ApplicationIdSchema)) id: number,
    @Body(new ZodValidationPipe(UpdateApplicationSchema)) body: UpdateApplication,
  ) {
    return this.applications.updateDeadline(session.user.id, id, body);
  }

  // RF18: a step's date, without changing the status.
  @Patch(':id/events/:eventId')
  updateEventDue(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(ApplicationIdSchema)) id: number,
    @Param('eventId', new ZodValidationPipe(EventIdSchema)) eventId: number,
    @Body(new ZodValidationPipe(UpdateEventDueSchema)) body: UpdateEventDue,
  ) {
    return this.applications.updateEventDue(session.user.id, id, eventId, body);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(ApplicationIdSchema)) id: number,
  ) {
    await this.applications.remove(session.user.id, id);
  }

  @Post(':id/transitions')
  async transition(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(ApplicationIdSchema)) id: number,
    @Body(new ZodValidationPipe(TransitionSchema)) body: TransitionBody,
  ) {
    const userId = session.user.id;
    const event = await this.applications.transition(
      id,
      body.to,
      { type: 'user', name: userId },
      {
        note: body.note,
        assignments: body.assignments,
        dueDate: body.dueDate,
        dueTime: body.dueTime,
        userId,
      },
    );
    return { event };
  }
}
