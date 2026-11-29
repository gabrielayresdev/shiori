import { BadRequestException, type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';

// Validates a request body or query against a Zod schema:
// @Body(new ZodValidationPipe(Schema)) or @Query(new ZodValidationPipe(Schema)).
export class ZodValidationPipe<T extends z.ZodType> implements PipeTransform {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.infer<T> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    throw new BadRequestException({
      reason: 'invalid_body',
      // Paths and messages only: never echo the submitted values back.
      issues: result.error.issues.map(({ path, message }) => ({ path, message })),
    });
  }
}
