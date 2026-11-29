// Dedup key for sources without their own job id. Only tracking parameters are
// dropped: some sites identify the job by the query (?id=1). The path keeps its
// case (some ids are case-sensitive) and the scheme is left out.

const TRACKING_PARAMS = new Set(
  [
    'gclid',
    'gclsrc',
    'dclid',
    'fbclid',
    'msclkid',
    'mc_cid',
    'mc_eid',
    '_hsenc',
    '_hsmi',
    'ref',
    'referrer',
    'source',
    'src',
    'trk',
    'trkInfo',
    'trackingId',
    'refId',
    'jobBoardSource',
    'origin',
    'lang',
    'locale',
  ].map((name) => name.toLowerCase()),
);

function isTracking(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.startsWith('utm_') || TRACKING_PARAMS.has(lower);
}

export function normalizeJobUrl(url: URL): string {
  // URL already lowercases the host and drops the default port.
  const host = url.host.replace(/^www\./, '');
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') || '/' : url.pathname;
  const params = new URLSearchParams();
  for (const [name, value] of url.searchParams) {
    if (!isTracking(name)) params.append(name, value);
  }
  params.sort();
  const query = params.toString();
  return host + path + (query ? `?${query}` : '');
}
