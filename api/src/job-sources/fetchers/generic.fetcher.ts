import { Injectable, Logger } from '@nestjs/common';
import {
  SourceBlockedError,
  SourceNotFoundError,
  SourceUnreachableError,
} from '../../common/errors.js';
import { safeFetch } from '../../common/safe-fetch.js';
import { htmlToText } from '../html-to-text.js';
import type { JobSourceFetcher } from '../job-source.port.js';
import { normalizeJobUrl } from '../normalize-url.js';

const BLOCKED_STATUSES = new Set([401, 403, 429, 999]);
const NOT_FOUND_STATUSES = new Set([404, 410]);
const CHALLENGE_TITLE = /<title[^>]*>\s*(just a moment|attention required)/i;

// Any URL: JSON-LD or the cleaned page text. Must stay last in JOB_FETCHERS.
@Injectable()
export class GenericFetcher implements JobSourceFetcher {
  readonly source = 'other';
  private readonly logger = new Logger(GenericFetcher.name);

  canHandle(): boolean {
    return true;
  }

  externalId(url: URL): string {
    return normalizeJobUrl(url);
  }

  async fetch(url: URL): Promise<string> {
    const res = await safeFetch(url);
    if (BLOCKED_STATUSES.has(res.status)) throw new SourceBlockedError(`status ${res.status}`);
    if (NOT_FOUND_STATUSES.has(res.status)) throw new SourceNotFoundError(`status ${res.status}`);
    if (res.status < 200 || res.status >= 300) {
      throw new SourceUnreachableError(`status ${res.status}`);
    }
    if (res.headers.get('cf-mitigated') === 'challenge' || CHALLENGE_TITLE.test(res.body)) {
      throw new SourceBlockedError('anti-bot challenge');
    }

    const { text, path } = htmlToText(res.body);
    this.logger.log(`${url.hostname} via ${path}: ${text.length} chars`);
    return text;
  }
}
