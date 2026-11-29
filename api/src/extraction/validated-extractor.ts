import { Logger } from '@nestjs/common';
import { ExtractionFailedError } from '../common/errors.js';
import { truncateText } from '../common/text.js';
import { dedupeStack, type JobData, JobDataSchema } from './job-data.schema.js';
import {
  BlockedLlmInputError,
  type LlmJobAdapter,
  MalformedLlmOutputError,
} from './llm-job-adapter.port.js';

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
        if (error instanceof BlockedLlmInputError) {
          const message = `attempt ${attempt + 1}: ${error.message}`;
          this.logger.warn(message);
          throw new ExtractionFailedError(message, text);
        }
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

const MAX_NOTES_CHARS = 5000;

// Cuts at the last line break before the limit and marks the cut.
function truncateNotes(notes: string): string {
  if (notes.length <= MAX_NOTES_CHARS) return truncateText(notes, MAX_NOTES_CHARS);
  const cut = truncateText(notes, MAX_NOTES_CHARS - 2);
  const lastBreak = cut.lastIndexOf('\n');
  return `${lastBreak > 0 ? cut.slice(0, lastBreak) : cut}\n…`;
}

function normalize(data: JobData): JobData {
  const blank = (value: string | null) => (value?.trim() ? value.trim() : null);
  return {
    ...data,
    company: data.company.trim(),
    title: data.title.trim(),
    location: blank(data.location),
    // Same cap as the notes field of POST /applications.
    notes: data.notes?.trim() ? truncateNotes(data.notes.trim()) : null,
    stack: dedupeStack(data.stack),
  };
}
