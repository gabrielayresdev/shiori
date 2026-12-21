import { Logger } from '@nestjs/common';
import { ExtractionFailedError } from '../common/errors.js';
import { isValidEmail, normalizeLinkedinUrl } from '../applications/contacts.schema.js';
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

const MAX_CONTACTS = 5;

// RF12: what the form couldn't save becomes null (a bad email, a URL that isn't
// LinkedIn), and a contact left with no name, email or LinkedIn is dropped,
// instead of failing the whole extraction.
function normalizeContacts(contacts: JobData['contacts']): JobData['contacts'] {
  const blank = (value: string | null, max: number) =>
    value?.trim() ? truncateText(value.trim(), max) : null;
  const seen = new Set<string>();
  return contacts
    .map((contact) => {
      const email = contact.email?.trim() ?? '';
      const linkedin = contact.linkedinUrl?.trim() ?? '';
      return {
        name: blank(contact.name, 200),
        role: blank(contact.role, 200),
        email: email && isValidEmail(email) ? email : null,
        linkedinUrl: linkedin ? normalizeLinkedinUrl(linkedin) : null,
      };
    })
    .filter((contact) => {
      if (!contact.name && !contact.email && !contact.linkedinUrl) return false;
      const key = JSON.stringify(contact).toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_CONTACTS);
}

function normalize(data: JobData): JobData {
  const blank = (value: string | null, max: number) =>
    value?.trim() ? truncateText(value.trim(), max) : null;
  return {
    ...data,
    // Clamped to the POST /applications limits, so the pre-filled form can be saved.
    company: truncateText(data.company.trim(), 200),
    title: truncateText(data.title.trim(), 200),
    location: blank(data.location, 200),
    // Same cap as the notes field of POST /applications.
    notes: data.notes?.trim() ? truncateNotes(data.notes.trim()) : null,
    // The form edits the stack as comma-separated text, so commas inside an
    // item ("Node.js (Express, NestJS)") would split it on save.
    stack: dedupeStack(
      data.stack.map((item) =>
        truncateText(item.replace(/^[\s,]+|[\s,]+$/g, '').replace(/\s*,\s*/g, ' / '), 50),
      ),
    ).slice(0, 30),
    contacts: normalizeContacts(data.contacts),
  };
}
