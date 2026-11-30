import { z } from 'zod';

// Postgres rejects NUL in text and lone surrogates in jsonb. Cutting a string by
// UTF-16 length can split a surrogate pair, so every stored or truncated text
// goes through here.
export function sanitizeText(text: string): string {
  // Lone surrogates → U+FFFD, then drop NUL.
  return text
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD')
    .replace(/\0/g, '');
}

// Cuts at `max` UTF-16 units without leaving half a surrogate pair at the end.
export function truncateText(text: string, max: number): string {
  let cut = text.slice(0, max);
  if (/[\uD800-\uDBFF]$/.test(cut)) cut = cut.slice(0, -1);
  return sanitizeText(cut);
}

// Zod field for user text: NUL and lone surrogates removed (Postgres rejects
// both), then trimmed and length-checked.
export const text = (min: number, max: number) =>
  z.string().transform(sanitizeText).pipe(z.string().trim().min(min).max(max));
