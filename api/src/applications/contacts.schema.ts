import { z } from 'zod';
import { RouteIdSchema } from '../common/route-id.js';
import { text } from '../common/text.js';

// RF12 limits. Mirrored in web/lib/contacts.ts: change both together.
export const MAX_CONTACTS_PER_IMPORT = 20;
const MAX_NAME = 200;
const MAX_ROLE = 200;
const MAX_EMAIL = 254;
const MAX_LINKEDIN = 2048;
const MAX_NOTES = 2000;

// https://linkedin.com or a subdomain (www., br., ...), the scheme optional on
// input ("linkedin.com/in/x"). Anything else is null, so the link the details
// open in a new tab can never be another site or a javascript: URL.
export function normalizeLinkedinUrl(value: string): string | null {
  const input = /^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`;
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  if (host !== 'linkedin.com' && !host.endsWith('.linkedin.com')) return null;
  return url.href.length <= MAX_LINKEDIN ? url.href : null;
}

export function isValidEmail(value: string): boolean {
  return value.length <= MAX_EMAIL && z.email().safeParse(value).success;
}

// Empty text clears the field (null).
const optionalText = (max: number) =>
  text(0, max)
    .nullable()
    .transform((value) => value || null);

const email = optionalText(MAX_EMAIL).pipe(z.email().nullable());

const linkedinUrl = optionalText(MAX_LINKEDIN).transform((value, ctx) => {
  if (value === null) return null;
  const url = normalizeLinkedinUrl(value);
  if (url === null) {
    ctx.addIssue({ code: 'custom', message: 'must be an https linkedin.com url' });
    return z.NEVER;
  }
  return url;
});

const FIELDS = {
  name: optionalText(MAX_NAME),
  role: optionalText(MAX_ROLE),
  email,
  linkedinUrl,
  notes: optionalText(MAX_NOTES),
};

export type ContactFields = { [K in keyof typeof FIELDS]: z.infer<(typeof FIELDS)[K]> };

// "At least a name, an email or a LinkedIn" (PRD §5).
export function hasIdentity(contact: Pick<ContactFields, 'name' | 'email' | 'linkedinUrl'>) {
  return !!(contact.name || contact.email || contact.linkedinUrl);
}

const IDENTITY_MESSAGE = 'needs a name, an email or a linkedin url';

// POST /applications/:id/contacts and each item of POST /applications
// `contacts`. A missing field is null.
export const CreateContactSchema = z
  .object({
    name: FIELDS.name.optional().transform((v) => v ?? null),
    role: FIELDS.role.optional().transform((v) => v ?? null),
    email: FIELDS.email.optional().transform((v) => v ?? null),
    linkedinUrl: FIELDS.linkedinUrl.optional().transform((v) => v ?? null),
    notes: FIELDS.notes.optional().transform((v) => v ?? null),
  })
  .refine(hasIdentity, IDENTITY_MESSAGE);

export type CreateContact = z.infer<typeof CreateContactSchema>;

// PATCH /contacts/:id: a missing field is kept, null or '' clears it. The
// identity rule runs in the service, on the saved row merged with the patch.
export const UpdateContactSchema = z.object({
  name: FIELDS.name.optional(),
  role: FIELDS.role.optional(),
  email: FIELDS.email.optional(),
  linkedinUrl: FIELDS.linkedinUrl.optional(),
  notes: FIELDS.notes.optional(),
});

export type UpdateContact = z.infer<typeof UpdateContactSchema>;

export const ContactsOnCreateSchema = z
  .array(CreateContactSchema)
  .max(MAX_CONTACTS_PER_IMPORT)
  .optional()
  .transform((value) => value ?? []);

export const ContactIdSchema = RouteIdSchema;
