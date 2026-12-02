import { Module } from '@nestjs/common';
import { ApplicationExperimentsController } from './application-experiments.controller.js';
import { ExperimentsController } from './experiments.controller.js';
import { ExperimentsService } from './experiments.service.js';

@Module({
  controllers: [ExperimentsController, ApplicationExperimentsController],
  providers: [ExperimentsService],
})
export class ExperimentsModule {}
