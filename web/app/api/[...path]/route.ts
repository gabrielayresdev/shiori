import { getEnv } from '@/lib/env';

// Long enough for an LLM extraction with retries.
const UPSTREAM_TIMEOUT_MS = 90_000;

// BFF: the browser only talks to Next; everything under /api/* is forwarded
// to the Nest API with the /api prefix stripped.

// Request headers the API needs. `origin` feeds Better Auth's CSRF check.
const FORWARDED_REQUEST_HEADERS = ['accept', 'content-type', 'cookie', 'origin', 'user-agent'];

// Better Auth's rate limiter needs exactly one client IP in x-forwarded-for;
// with several entries it falls back to one bucket shared by every client.
// Keep only the rightmost entry: the one our own proxy (Caddy) appended.
// This is only sound while `web` is reachable solely through Caddy (no
// published port); otherwise a client could pick its own IP per request.
function clientIp(req: Request): string | undefined {
  return req.headers.get('x-forwarded-for')?.split(',').pop()?.trim() || undefined;
}

// fetch() already decoded the body, so the encoding/length headers would be wrong.
// set-cookie is re-added below, one header per cookie.
const DROPPED_RESPONSE_HEADERS = new Set([
  'connection',
  'content-encoding',
  'content-length',
  'keep-alive',
  'set-cookie',
  'transfer-encoding',
]);

async function proxy(req: Request, { params }: RouteContext<'/api/[...path]'>) {
  const { path } = await params;
  const { search } = new URL(req.url);

  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = req.headers.get(name);
    if (value) headers.set(name, value);
  }
  const ip = clientIp(req);
  if (ip) headers.set('x-forwarded-for', ip);

  let res: Response;
  try {
    res = await fetch(
      `${getEnv().API_INTERNAL_URL}/${path.map(encodeURIComponent).join('/')}${search}`,
      {
        method: req.method,
        headers,
        body: ['GET', 'HEAD'].includes(req.method) ? undefined : await req.arrayBuffer(),
        redirect: 'manual',
        cache: 'no-store',
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      },
    );
  } catch (error) {
    console.error('Upstream API request failed:', error instanceof Error ? error.message : error);
    return Response.json({ code: 'UPSTREAM_UNAVAILABLE' }, { status: 502 });
  }

  const responseHeaders = new Headers();
  res.headers.forEach((value, name) => {
    if (!DROPPED_RESPONSE_HEADERS.has(name)) responseHeaders.set(name, value);
  });
  // Each Set-Cookie must stay a separate header for the session cookie to work.
  for (const cookie of res.headers.getSetCookie()) {
    responseHeaders.append('set-cookie', cookie);
  }

  return new Response(res.body, { status: res.status, headers: responseHeaders });
}

export { proxy as GET, proxy as POST, proxy as PATCH, proxy as PUT, proxy as DELETE };
