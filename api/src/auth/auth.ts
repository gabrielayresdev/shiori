import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { APIError } from 'better-auth/api';
import { env } from '../common/env.js';
import { prisma } from '../common/prisma/prisma.client.js';

export const auth = betterAuth({
  // The browser calls /api/auth/* on the Next domain; the BFF strips /api.
  basePath: '/auth',
  baseURL: env.PUBLIC_WEB_URL,
  trustedOrigins: [env.PUBLIC_WEB_URL],
  secret: env.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma, { provider: 'postgresql' }),
  // No sendResetPassword: there is no email in the MVP, so the
  // forgot-password flow stays disabled. Resets go through the CLI script.
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
  },
  databaseHooks: {
    user: {
      create: {
        before: (user) => {
          const email = user.email.trim().toLowerCase();
          if (!env.ALLOWED_SIGNUP_EMAILS.includes(email)) {
            throw new APIError('FORBIDDEN', { code: 'EMAIL_NOT_ALLOWED' });
          }
          return Promise.resolve({ data: user });
        },
      },
    },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      '/sign-in/email': { window: 60, max: 5 },
      '/sign-up/email': { window: 60, max: 5 },
      '/change-password': { window: 60, max: 5 },
    },
  },
});
