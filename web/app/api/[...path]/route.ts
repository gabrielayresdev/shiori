import { getEnv } from '@/lib/env';

// Long enough for an LLM extraction with retries.
const UPSTREAM_TIMEOUT_MS = 90_000;

// Larger than any body the API accepts (512kb JSON). Checked before buffering,
// since this route runs for anyone, signed in or not.
const MAX_BODY_BYTES = 1024 * 1024;

// The request body, or null when it is over the limit. Reads the stream with a
// cap, because content-length can be missing (chunked) or wrong.
async function readBody(req: Request): Promise<Uint8Array<ArrayBuffer> | null> {
  const length = Number(req.headers.get('content-length'));
  if (Number.isFinite(length) && length > MAX_BODY_BYTES) return null;
  if (!req.body) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = req.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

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

  let body: Uint8Array<ArrayBuffer> | null | undefined;
  try {
    body = ['GET', 'HEAD'].includes(req.method) ? undefined : await readBody(req);
  } catch {
    // The client dropped the connection mid-upload.
    return Response.json({ code: 'BAD_REQUEST' }, { status: 400 });
  }
  if (body === null) return Response.json({ code: 'PAYLOAD_TOO_LARGE' }, { status: 413 });

  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = req.headers.get(name);
    if (value) headers.set(name, value);
  }
  // RF17: the MCP server authenticates by `Authorization: Bearer <key>`. No
  // other route takes that header, so it is forwarded only to /mcp.
  if (path.length === 1 && path[0] === 'mcp') {
    const authorization = req.headers.get('authorization');
    if (authorization) headers.set('authorization', authorization);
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
        body,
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
