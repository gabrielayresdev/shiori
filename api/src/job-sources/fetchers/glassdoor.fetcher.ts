import { Injectable } from '@nestjs/common';
import type { JobSourceFetcher } from '../job-source.port.js';
import { normalizeJobUrl } from '../normalize-url.js';
import { GenericFetcher } from './generic.fetcher.js';

// Glassdoor's own country domains only: a look-alike (glassdoor.ws) must not
// share the `jl` dedup key with real postings.
const GLASSDOOR_HOST =
  /(^|\.)glassdoor\.(com|com\.br|com\.au|com\.ar|com\.mx|co\.uk|co\.in|ca|de|fr|es|it|nl|be|at|ch|ie|sg|co\.nz|nz|com\.hk)$/;
const JOB_ID = /^\d{5,}$/;

// Glassdoor links carry a new set of tracking params on every click (guid,
// jrtk, uido, pos...), so the job id is the dedup key. Glassdoor answers server
// requests with a Cloudflare challenge, so the fetch usually ends as `blocked`
// and the text comes from the browser (the bookmarklet in Settings, or pasting).
@Injectable()
export class GlassdoorFetcher implements JobSourceFetcher {
  readonly source = 'glassdoor';

  constructor(private readonly generic: GenericFetcher) {}

  canHandle(url: URL): boolean {
    return GLASSDOOR_HOST.test(url.hostname);
  }

  // Without a job id (a search page whose URL didn't pick up `jl`), the
  // normalized URL, as for any site: the pasted text is still worth importing.
  externalId(url: URL): string {
    const id = url.searchParams.get('jl') ?? url.searchParams.get('jobListingId');
    return id && JOB_ID.test(id) ? id : normalizeJobUrl(url);
  }

  // Same page handling as any site: JSON-LD or page text, challenge → blocked.
  fetch(url: URL): Promise<string> {
    return this.generic.fetch(url);
  }
}
