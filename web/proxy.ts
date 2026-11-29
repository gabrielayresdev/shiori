import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';

const PUBLIC_PATHS = ['/login', '/signup'];

// Optimistic check only (cookie present). The (app) layout validates the
// session against the API, and the API guard is the real protection.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC_PATHS.includes(pathname)) return NextResponse.next();

  if (!getSessionCookie(request)) {
    return NextResponse.redirect(new URL('/login', request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Skip the BFF route, Next internals and any path with a file extension
  // (public/ files, robots.txt, metadata images).
  matcher: ['/((?!api/|_next/|.*\\..*).*)'],
};
