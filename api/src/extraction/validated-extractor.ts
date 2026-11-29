import { Logger } from '@nestjs/common';
import { ExtractionFailedError } from '../common/errors.js';
import { dedupeStack, type JobData, JobDataSchema } from './job-data.schema.js';
import { type LlmJobAdapter, MalformedLlmOutputError } from './llm-job-adapter.port.js';

// Wraps any adapter with Zod validation and retries that feed the errors back.
export class ValidatedJobExtractor {
  private readonly logger = new Logger(ValidatedJobExtractor.name);

  constructor(
    private readonly adapter: LlmJobAdapter,
    private readonly maxRetries = 2,
  ) {}

  async extract(text: string): Promise<JobData> {
    let feedback: string | undefined;
    let failedPaths: string[] = [];
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      let raw: unknown;
      try {
        raw = await this.adapter.extractRaw(text, feedback);
      } catch (error) {
        if (!(error instanceof MalformedLlmOutputError)) throw error;
        this.logger.warn(`attempt ${attempt + 1}: ${error.message}`);
        feedback = 'The answer was not valid JSON matching the schema.';
        failedPaths = ['(json)'];
        continue;
      }
      const result = JobDataSchema.safeParse(raw);
      if (result.success) return normalize(result.data);
      failedPaths = result.error.issues.map((issue) => issue.path.join('.') || '(root)');
      this.logger.warn(`attempt ${attempt + 1}: invalid fields ${failedPaths.join(', ')}`);
      feedback = result.error.issues
        .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
        .join('\n');
    }
    throw new ExtractionFailedError(
      `${this.maxRetries + 1} attempts failed: ${failedPaths.join(', ')}`,
      text,
    );
  }
}

function normalize(data: JobData): JobData {
  const blank = (value: string | null) => (value?.trim() ? value.trim() : null);
  return {
    ...data,
    company: data.company.trim(),
    title: data.title.trim(),
    location: blank(data.location),
    stack: dedupeStack(data.stack),
  };
}
