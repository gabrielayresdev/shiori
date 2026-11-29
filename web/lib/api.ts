import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getEnv } from '@/lib/env';

// Calls the Nest API over the internal URL, forwarding the browser's cookies
// so the session is honored.
async function callApi(path: string, init: RequestInit = {}) {
  const cookieHeader = (await cookies()).toString();
  const headers = new Headers(init.headers);
  if (cookieHeader) headers.set('cookie', cookieHeader);
  return fetch(`${getEnv().API_INTERNAL_URL}${path}`, { ...init, headers, cache: 'no-store' });
}

// For Server Components that load data. Next renders a page in parallel with
// its layout, so the layout's session check does not gate the page: the API
// guard does. A 401 here sends the user to /login.
export async function apiFetch(path: string, init?: RequestInit) {
  const res = await callApi(path, init);
  if (res.status === 401) redirect('/login');
  return res;
}

export type CurrentUser = { id: string; name: string; email: string };

// Returns null when there is no valid session.
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const res = await callApi('/me');
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(`GET /me failed with ${res.status}`);
  return (await res.json()) as CurrentUser;
}
