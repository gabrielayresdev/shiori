// A job source: knows how to identify a job from its URL and how to turn the
// page into text for the LLM. Fetchers never produce structured data for saving.
export interface JobSourceFetcher {
  readonly source: string;
  canHandle(url: URL): boolean;
  // No network. Throws InvalidUrlError when the URL has no job id.
  externalId(url: URL): string;
  // Text for the LLM. Throws SourceBlockedError, SourceEmptyError,
  // SourceNotFoundError, SourceUnreachableError or InvalidUrlError.
  fetch(url: URL): Promise<string>;
}

// Array of fetchers, most specific first; GenericFetcher must stay last.
export const JOB_FETCHERS = Symbol('JOB_FETCHERS');
