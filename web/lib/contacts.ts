import { z } from 'zod';

// RF12. Mirrors api/src/applications/contacts.schema.ts: change both together.
export const MAX_CONTACTS_PER_IMPORT = 20;

// A contact as the API returns it (GET /applications/:id `contacts`, and the
// POST/PATCH responses).
export type Contact = {
  id: number;
  name: string | null;
  role: string | null;
  email: string | null;
  // Always https://linkedin.com or a subdomain (checked by the API).
  linkedinUrl: string | null;
  notes: string | null;
  createdAt: string;
};

export type ContactField = 'name' | 'role' | 'email' | 'linkedinUrl' | 'notes';

// Same rule as the API: https, linkedin.com or a subdomain; the scheme may be
// left out ("linkedin.com/in/x"). null when it isn't such a URL.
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
  return url.href.length <= 2048 ? url.href : null;
}

// The contact form (import review and details). Every field is text; empty
// means not informed.
export const ContactFormSchema = z
  .object({
    name: z.string().trim().max(200, 'O nome pode ter no máximo 200 caracteres.'),
    role: z.string().trim().max(200, 'O cargo pode ter no máximo 200 caracteres.'),
    email: z
      .string()
      .trim()
      .max(254, 'O email pode ter no máximo 254 caracteres.')
      .refine((value) => !value || z.email().safeParse(value).success, 'Email inválido.'),
    linkedinUrl: z
      .string()
      .trim()
      .refine(
        (value) => !value || normalizeLinkedinUrl(value) !== null,
        'Use um link do LinkedIn (linkedin.com/in/…).',
      ),
    notes: z.string().trim().max(2000, 'A nota pode ter no máximo 2000 caracteres.'),
  })
  .superRefine((value, ctx) => {
    if (!value.name && !value.email && !value.linkedinUrl) {
      ctx.addIssue({
        code: 'custom',
        path: ['name'],
        message: 'Informe o nome, o email ou o LinkedIn.',
      });
    }
  });

export type ContactForm = z.infer<typeof ContactFormSchema>;

export const EMPTY_CONTACT_FORM: ContactForm = {
  name: '',
  role: '',
  email: '',
  linkedinUrl: '',
  notes: '',
};

export function contactToForm(contact: Partial<Record<ContactField, string | null>>): ContactForm {
  return {
    name: contact.name ?? '',
    role: contact.role ?? '',
    email: contact.email ?? '',
    linkedinUrl: contact.linkedinUrl ?? '',
    notes: contact.notes ?? '',
  };
}

// The API body: empty fields go as null (on a PATCH, null clears the field).
export function contactFormToBody(values: ContactForm): Record<ContactField, string | null> {
  return {
    name: values.name || null,
    role: values.role || null,
    email: values.email || null,
    linkedinUrl: values.linkedinUrl ? normalizeLinkedinUrl(values.linkedinUrl) : null,
    notes: values.notes || null,
  };
}

// The name shown for a contact: the name, else the email, else "LinkedIn".
export function contactTitle(contact: Contact): string {
  return contact.name || contact.email || 'Contato no LinkedIn';
}
