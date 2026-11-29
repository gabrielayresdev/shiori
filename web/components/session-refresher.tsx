'use client';

import { useEffect } from 'react';
import { authClient } from '@/lib/auth-client';

// Server-side /me checks extend the session in the DB but cannot update the
// browser cookie. Asking Better Auth for the session from the browser lets it
// send the refreshed Set-Cookie through the BFF.
export function SessionRefresher() {
  useEffect(() => {
    void authClient.getSession();
  }, []);
  return null;
}
