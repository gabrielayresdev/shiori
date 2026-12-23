// "Enviar ao Shiori" bookmarklet: runs on a job page in the user's own browser,
// so it works on sites that block server fetches (Glassdoor's Cloudflare
// challenge). It reads the job text from the page and opens /import with the
// URL and text in the fragment, which is never sent to a server.
//
// The function is serialized with toString(), so it must not reference
// anything outside itself, and its syntax stays plain (no optional chaining
// or spread) so the compiler has no helper to inject.

// Same cap as the API's MAX_TEXT_CHARS.
const MAX_TEXT = 20_000;

function sendToShiori(origin: string, maxText: number) {
  const MIN_TEXT = 300;
  // Job detail panes first: Glassdoor's search page also lists other jobs.
  const selectors = [
    '[data-test="job-details"]',
    '[class*="JobDetails_jobDetailsContainer"]',
    '[data-test="jobDescriptionContent"]',
    '[class*="JobDetails_jobDescription"]',
  ];
  const textOf = (element: Element | null) =>
    element instanceof HTMLElement ? element.innerText.trim() : '';

  // A selection wins: the user picked the text by hand.
  let text = String(window.getSelection() || '').trim();
  if (text.length < 200) text = '';
  for (let i = 0; !text && i < selectors.length; i++) {
    const found = textOf(document.querySelector(selectors[i]));
    if (found.length >= MIN_TEXT) text = found;
  }
  if (!text) {
    const roots = document.querySelectorAll('main, article');
    for (let i = 0; i < roots.length; i++) {
      const found = textOf(roots[i]);
      if (found.length > text.length) text = found;
    }
    if (text.length < MIN_TEXT) text = textOf(document.body);
  }
  text = text
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim()
    .slice(0, maxText);

  // Glassdoor links carry kilobytes of tracking params: the path and the job
  // id are enough. Without an id (a search page), the URL is the same for every
  // job opened there, so it goes empty and the user pastes the job's link.
  // Any other URL goes as is, unless it is too long to import.
  let url = location.href;
  // Same hosts as GLASSDOOR_HOST in the API's glassdoor.fetcher.ts.
  const glassdoorHost =
    /(^|\.)glassdoor\.(com|com\.br|com\.au|com\.ar|com\.mx|co\.uk|co\.in|ca|de|fr|es|it|nl|be|at|ch|ie|sg|co\.nz|nz|com\.hk)$/;
  if (glassdoorHost.test(location.hostname)) {
    const params = new URLSearchParams(location.search);
    const param = params.has('jl') ? 'jl' : 'jobListingId';
    const jobId = params.get(param) || '';
    url = /^\d{5,}$/.test(jobId)
      ? location.origin + location.pathname + '?' + param + '=' + jobId
      : '';
  }
  if (url.length > 2048) url = '';

  // noopener: the job page gets no handle on the Shiori tab.
  window.open(
    origin + '/import#' + new URLSearchParams({ url: url, text: text }),
    '_blank',
    'noopener,noreferrer',
  );
}

export function bookmarkletHref(origin: string): string {
  const code = `(${sendToShiori.toString()})(${JSON.stringify(origin)},${MAX_TEXT});void 0`;
  return `javascript:${encodeURIComponent(code)}`;
}

export type ImportHandoff = { url: string; text: string };

// Reads what the bookmarklet put in the fragment of /import. A URL too long to
// import is dropped, not cut (cutting could lose the job id): the user types it.
export function readImportHandoff(hash: string): ImportHandoff | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const rawUrl = params.get('url')?.trim() ?? '';
  const url = rawUrl.length <= 2048 ? rawUrl : '';
  const text = (params.get('text') ?? '').trim().slice(0, MAX_TEXT);
  return url || text ? { url, text } : null;
}
