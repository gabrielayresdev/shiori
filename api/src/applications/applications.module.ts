import { Module } from '@nestjs/common';
import { JobSourcesModule } from '../job-sources/job-sources.module.js';
import { ApplicationsController } from './applications.controller.js';
import { ApplicationsService } from './applications.service.js';
import { ContactsController } from './contacts.controller.js';
import { ContactsService } from './contacts.service.js';

@Module({
  imports: [JobSourcesModule],
  controllers: [ApplicationsController, ContactsController],
  providers: [ApplicationsService, ContactsService],
  exports: [ApplicationsService],
})
export class ApplicationsModule {}
