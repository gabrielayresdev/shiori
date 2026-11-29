import { createAuthClient } from 'better-auth/react';

// No baseURL: the client uses the current origin, and requests go through the BFF.
export const authClient = createAuthClient({ basePath: '/api/auth' });
