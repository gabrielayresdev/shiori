import { Inject, Injectable } from '@nestjs/common';
import { InvalidUrlError } from '../common/errors.js';
import { JOB_FETCHERS, type JobSourceFetcher } from './job-source.port.js';

export type ResolvedJob = {
  fetcher: JobSourceFetcher;
  url: URL;
  source: string;
  externalId: string;
};

@Injectable()
export class JobSourceResolver {
  constructor(@Inject(JOB_FETCHERS) private readonly fetchers: JobSourceFetcher[]) {}

  // Picks the fetcher and computes the dedup key from the pasted URL, without
  // touching the network.
  resolve(rawUrl: string): ResolvedJob {
    const url = parseJobUrl(rawUrl);
    // GenericFetcher accepts any URL, so there is always a match.
    const fetcher = this.fetchers.find((f) => f.canHandle(url))!;
    return { fetcher, url, source: fetcher.source, externalId: fetcher.externalId(url) };
  }
}

function parseJobUrl(rawUrl: string): URL {
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    throw new InvalidUrlError('unparseable url');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new InvalidUrlError('unsupported scheme');
  }
  return url;
}
