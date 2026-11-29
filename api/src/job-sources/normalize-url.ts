// Dedup key for sources without their own job id. Only tracking parameters are
// dropped: some sites identify the job by the query (?id=1). The path keeps its
// case (some ids are case-sensitive) and the scheme is left out. The fragment
// is kept only when it is a route.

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
  const query = cleanQuery(url.searchParams);
  // Hash routes (#/vaga/123, #!/job/1) identify the job on SPA boards; other
  // fragments are in-page anchors.
  const route = /^#!?\//.test(url.hash) ? cleanRoute(url.hash) : '';
  return host + path + (query ? `?${query}` : '') + route;
}

// Drops tracking params and sorts the rest.
function cleanQuery(searchParams: URLSearchParams): string {
  const params = new URLSearchParams();
  for (const [name, value] of searchParams) {
    if (!isTracking(name)) params.append(name, value);
  }
  params.sort();
  return params.toString();
}

// A hash route can carry its own query (#/vaga/123?utm_source=x): same cleanup,
// and no trailing slash on the route path.
function cleanRoute(hash: string): string {
  const [routePath, routeQuery = ''] = hash.split(/\?(.*)/s, 2);
  const query = cleanQuery(new URLSearchParams(routeQuery));
  const path = routePath.replace(/\/+$/, '');
  // An empty route (#/, #!/) is the page itself.
  if (/^#!?$/.test(path) && !query) return '';
  return (path || routePath) + (query ? `?${query}` : '');
}
