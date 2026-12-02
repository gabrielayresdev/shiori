import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  type CreateExperiment,
  CreateExperimentSchema,
  ExperimentIdSchema,
  type UpdateExperiment,
  UpdateExperimentSchema,
} from './experiments.schema.js';
import { ExperimentsService } from './experiments.service.js';

@Controller('experiments')
export class ExperimentsController {
  constructor(private readonly experiments: ExperimentsService) {}

  @Get()
  async list(@Session() session: UserSession) {
    return { experiments: await this.experiments.list(session.user.id) };
  }

  @Post()
  async create(
    @Session() session: UserSession,
    @Body(new ZodValidationPipe(CreateExperimentSchema)) body: CreateExperiment,
  ) {
    return { experiment: await this.experiments.create(session.user.id, body) };
  }

  @Patch(':id')
  async update(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(ExperimentIdSchema)) id: number,
    @Body(new ZodValidationPipe(UpdateExperimentSchema)) body: UpdateExperiment,
  ) {
    return { experiment: await this.experiments.update(session.user.id, id, body) };
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(ExperimentIdSchema)) id: number,
  ) {
    await this.experiments.remove(session.user.id, id);
  }

  @Get(':id/results')
  results(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(ExperimentIdSchema)) id: number,
  ) {
    return this.experiments.results(session.user.id, id);
  }
}
