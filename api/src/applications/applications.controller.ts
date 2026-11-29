import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  type CreateApplication,
  CreateApplicationSchema,
  type ListApplicationsQuery,
  ListApplicationsQuerySchema,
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
}
