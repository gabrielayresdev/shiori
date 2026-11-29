import { Injectable } from '@nestjs/common';
import { ApplicationsService } from '../applications/applications.service.js';
import { DuplicateApplicationError } from '../common/errors.js';
import { truncateText } from '../common/text.js';
import { MAX_TEXT_CHARS } from '../job-sources/html-to-text.js';
import { JobSourceResolver } from '../job-sources/job-source.resolver.js';
import type { Extract } from './extraction.schema.js';
import { LlmAdapterFactory } from './llm-adapter.factory.js';

// POST /extract: never saves anything; the user reviews the data first.
@Injectable()
export class ExtractionService {
  constructor(
    private readonly llmFactory: LlmAdapterFactory,
    private readonly resolver: JobSourceResolver,
    private readonly applications: ApplicationsService,
  ) {}

  async extract(userId: string, body: Extract) {
    // LLM settings first, so a 412 costs no fetch.
    const extractor = await this.llmFactory.forUser(userId);
    // source/externalId always come from the URL, even for pasted text.
    const { fetcher, url, source, externalId } = this.resolver.resolve(body.url);
    const duplicateId = await this.applications.findDuplicateId(userId, source, externalId);
    if (duplicateId !== null) throw new DuplicateApplicationError(duplicateId);

    const text = body.text ? truncateText(body.text, MAX_TEXT_CHARS) : await fetcher.fetch(url);
    const data = await extractor.extract(text);
    return { data, source, externalId, text };
  }
}
