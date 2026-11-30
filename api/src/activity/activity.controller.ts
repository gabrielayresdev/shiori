import { Controller, Get, Param } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { ActivityDateSchema } from './activity.schema.js';
import { ActivityService } from './activity.service.js';

@Controller('activity')
export class ActivityController {
  constructor(private readonly activity: ActivityService) {}

  @Get()
  summary(@Session() session: UserSession) {
    return this.activity.summary(session.user.id, new Date());
  }

  @Get(':date')
  day(
    @Session() session: UserSession,
    @Param('date', new ZodValidationPipe(ActivityDateSchema)) date: string,
  ) {
    return this.activity.day(session.user.id, date);
  }
}
