import { Body, Controller, Delete, HttpCode, Param, Put } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApplicationIdSchema } from '../applications/applications.schema.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  type AssignVariant,
  AssignVariantSchema,
  ExperimentIdSchema,
} from './experiments.schema.js';
import { ExperimentsService } from './experiments.service.js';

// Assigning a variant from the application details (RF14, D6).
@Controller('applications/:id/experiments')
export class ApplicationExperimentsController {
  constructor(private readonly experiments: ExperimentsService) {}

  @Put(':experimentId')
  async assign(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(ApplicationIdSchema)) id: number,
    @Param('experimentId', new ZodValidationPipe(ExperimentIdSchema)) experimentId: number,
    @Body(new ZodValidationPipe(AssignVariantSchema)) body: AssignVariant,
  ) {
    const assignment = await this.experiments.assign(
      session.user.id,
      id,
      experimentId,
      body.variantId,
    );
    return { assignment };
  }

  @Delete(':experimentId')
  @HttpCode(204)
  async unassign(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(ApplicationIdSchema)) id: number,
    @Param('experimentId', new ZodValidationPipe(ExperimentIdSchema)) experimentId: number,
  ) {
    await this.experiments.unassign(session.user.id, id, experimentId);
  }
}
