import { z } from 'zod';

// The URL is only length-checked here: a malformed one is an `invalid_url`
// from the resolver, not an `invalid_body`.
export const ExtractSchema = z.object({
  url: z.string().trim().min(1).max(2048),
  // Pasted job text: skips the fetch. Truncated to 20k characters.
  text: z.string().trim().min(1).max(50_000).optional(),
});

export type Extract = z.infer<typeof ExtractSchema>;
