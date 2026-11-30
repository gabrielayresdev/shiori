import { z } from 'zod';

// Route :id for serial ids. Capped at Postgres int4, so a huge id answers 400,
// not a 500 from Prisma.
// Digits only: Number() would also accept '0x10', '1e1' or ' 12 '.
export const RouteIdSchema = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .pipe(z.number().max(2_147_483_647));
