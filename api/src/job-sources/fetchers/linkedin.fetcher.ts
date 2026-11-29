import { Injectable, Logger } from '@nestjs/common';
import { load } from 'cheerio';
import {
  InvalidUrlError,
  SourceBlockedError,
  SourceEmptyError,
  SourceNotFoundError,
  SourceUnreachableError,
} from '../../common/errors.js';
import { safeFetch } from '../../common/safe-fetch.js';
import { buildSourceText, fragmentToText, type SourceField } from '../html-to-text.js';
import type { JobSourceFetcher } from '../job-source.port.js';

const MIN_LINKEDIN_DESCRIPTION = 50;
const VIEW_PATH = /\/jobs\/view\/(?:[^/]*-)?(\d+)/;

// Uses LinkedIn's public guest endpoint for one job at a time, triggered by
// the user. Undocumented and may change; never use it for crawling.
@Injectable()
export class LinkedinFetcher implements JobSourceFetcher {
  readonly source = 'linkedin';
  private readonly logger = new Logger(LinkedinFetcher.name);

  canHandle(url: URL): boolean {
    return url.hostname === 'linkedin.com' || url.hostname.endsWith('.linkedin.com');
  }

  externalId(url: URL): string {
    const id = VIEW_PATH.exec(url.pathname)?.[1] ?? url.searchParams.get('currentJobId');
    if (!id || !/^\d+$/.test(id)) throw new InvalidUrlError('linkedin url without a job id');
    return id;
  }

  async fetch(url: URL): Promise<string> {
    const id = this.externalId(url);
    const res = await safeFetch(
      new URL(`https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${id}`),
    );
    if (res.status === 404 || res.status === 410) {
      throw new SourceNotFoundError(`status ${res.status}`);
    }
    if ([401, 403, 429, 999].includes(res.status)) {
      throw new SourceBlockedError(`status ${res.status}`);
    }
    if (res.status !== 200) throw new SourceUnreachableError(`status ${res.status}`);

    const $ = load(res.body);
    const text = (selector: string) => $(selector).first().text().replace(/\s+/g, ' ').trim();
    const title = text('.top-card-layout__title') || text('.topcard__title');
    if (!title || $('.authwall, [class*="authwall"]').length > 0) {
      throw new SourceBlockedError('authwall or missing title');
    }

    const fields: SourceField[] = [
      ['título', title],
      ['empresa', text('.topcard__org-name-link')],
      ['local', text('.topcard__flavor--bullet')],
    ];
    $('.description__job-criteria-item').each((_, item) => {
      const label = $(item).find('.description__job-criteria-subheader').text().trim();
      const value = $(item).find('.description__job-criteria-text').text().trim();
      if (label && value) fields.push([label, value]);
    });

    const descriptionHtml =
      $('.show-more-less-html__markup').first().html() ?? $('.description__text').first().html();
    const description = fragmentToText(descriptionHtml ?? '');
    // The title parsed, so this is a real posting: a short description is still
    // content (the 300-char minimum is for pages rendered by JavaScript), but a
    // stub like "Sobre a vaga" is not.
    if (description.length < MIN_LINKEDIN_DESCRIPTION) {
      throw new SourceEmptyError(`description has ${description.length} chars`);
    }

    const result = buildSourceText(fields, description);
    this.logger.log(`job ${id}: ${result.length} chars`);
    return result;
  }
}
