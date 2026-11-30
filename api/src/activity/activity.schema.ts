import { z } from 'zod';

// Route :date of GET /activity/:date, a local date in APP_TIME_ZONE.
// Year 0000 passes z.iso.date() but Postgres rejects it, which would be a 500.
export const ActivityDateSchema = z.iso.date().refine((date) => !date.startsWith('0000'));
