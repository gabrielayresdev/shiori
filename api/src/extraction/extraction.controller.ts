import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { type Extract, ExtractSchema } from './extraction.schema.js';
import { ExtractionService } from './extraction.service.js';

@Controller('extract')
export class ExtractionController {
  constructor(private readonly extraction: ExtractionService) {}

  @Post()
  @HttpCode(200)
  extract(
    @Session() session: UserSession,
    @Body(new ZodValidationPipe(ExtractSchema)) body: Extract,
  ) {
    return this.extraction.extract(session.user.id, body);
  }
}
