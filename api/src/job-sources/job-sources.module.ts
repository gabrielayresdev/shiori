import { Module } from '@nestjs/common';
import { GenericFetcher } from './fetchers/generic.fetcher.js';
import { GlassdoorFetcher } from './fetchers/glassdoor.fetcher.js';
import { LinkedinFetcher } from './fetchers/linkedin.fetcher.js';
import { JOB_FETCHERS, type JobSourceFetcher } from './job-source.port.js';
import { JobSourceResolver } from './job-source.resolver.js';

@Module({
  providers: [
    LinkedinFetcher,
    GlassdoorFetcher,
    GenericFetcher,
    {
      provide: JOB_FETCHERS,
      // Order matters: the first fetcher that can handle a URL wins, and
      // GenericFetcher accepts any URL, so it stays last.
      useFactory: (
        linkedin: LinkedinFetcher,
        glassdoor: GlassdoorFetcher,
        generic: GenericFetcher,
      ): JobSourceFetcher[] => [linkedin, glassdoor, generic],
      inject: [LinkedinFetcher, GlassdoorFetcher, GenericFetcher],
    },
    JobSourceResolver,
  ],
  exports: [JobSourceResolver],
})
export class JobSourcesModule {}
