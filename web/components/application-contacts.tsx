'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ExternalLink, Mail } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ContactFieldset } from '@/components/contact-fieldset';
import { Button } from '@/components/ui/button';
import {
  type Contact,
  type ContactForm,
  ContactFormSchema,
  contactFormToBody,
  contactTitle,
  contactToForm,
  EMPTY_CONTACT_FORM,
} from '@/lib/contacts';
import { contactErrorMessage } from '@/lib/labels';

type Editing = { kind: 'new' } | { kind: 'edit'; id: number } | null;

// RF12: the contacts in the application details. Add, edit and remove inline;
// every change reloads the details (onChanged). Contacts aren't status
// changes, so the list and the chart don't need a router.refresh().
export function ApplicationContacts({
  applicationId,
  contacts,
  onChanged,
}: {
  applicationId: number;
  contacts: Contact[];
  onChanged: () => void;
}) {
  const [requested, setEditing] = useState<Editing>(null);
  const [error, setError] = useState<string | null>(null);

  // A reload can drop the contact being edited (removed in another tab): its
  // editor is gone, so nothing is being edited.
  const editing =
    requested?.kind === 'edit' && !contacts.some((contact) => contact.id === requested.id)
      ? null
      : requested;

  function open(next: Editing) {
    setEditing(next);
    setError(null);
  }

  // A slow save can finish after its editor is gone: only close that editor,
  // not another one opened since.
  function closeEditor(id: number) {
    setEditing((current) => (current?.kind === 'edit' && current.id === id ? null : current));
    setError(null);
  }

  return (
    <section aria-label="Contatos" className="grid gap-2">
      <h3 className="text-sm font-medium">Contatos</h3>
      {contacts.length === 0 && editing?.kind !== 'new' && (
        <p className="text-sm text-muted-foreground">Nenhum contato.</p>
      )}
      {contacts.length > 0 && (
        <ul className="grid gap-2">
          {contacts.map((contact) =>
            editing?.kind === 'edit' && editing.id === contact.id ? (
              <li key={contact.id}>
                <ContactEditor
                  applicationId={applicationId}
                  contact={contact}
                  onDone={() => {
                    closeEditor(contact.id);
                    onChanged();
                  }}
                  onCancel={() => open(null)}
                  onGone={(message) => {
                    closeEditor(contact.id);
                    setError(message);
                    onChanged();
                  }}
                />
              </li>
            ) : (
              <ContactItem
                key={contact.id}
                contact={contact}
                disabled={editing !== null}
                onEdit={() => open({ kind: 'edit', id: contact.id })}
                onRemoved={onChanged}
                onError={setError}
              />
            ),
          )}
        </ul>
      )}
      {editing?.kind === 'new' ? (
        <ContactEditor
          applicationId={applicationId}
          contact={null}
          onDone={() => {
            open(null);
            onChanged();
          }}
          onCancel={() => open(null)}
          onGone={(message) => {
            open(null);
            setError(message);
          }}
        />
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="justify-self-start"
          disabled={editing !== null}
          onClick={() => open({ kind: 'new' })}
        >
          Adicionar contato
        </Button>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}

function ContactItem({
  contact,
  disabled,
  onEdit,
  onRemoved,
  onError,
}: {
  contact: Contact;
  disabled: boolean;
  onEdit: () => void;
  onRemoved: () => void;
  onError: (message: string | null) => void;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  // The API only stores https linkedin.com URLs; checked again before it
  // becomes a link.
  const linkedin = contact.linkedinUrl?.startsWith('https://') ? contact.linkedinUrl : null;

  async function remove() {
    setBusy(true);
    onError(null);
    try {
      const res = await fetch(`/api/contacts/${contact.id}`, { method: 'DELETE' });
      if (res.status === 401) {
        router.push('/login');
        return;
      }
      // 404: already gone (another tab), which is what the user wanted.
      if (!res.ok && res.status !== 404) {
        onError(contactErrorMessage(await res.json().catch(() => ({}))));
        setBusy(false);
        return;
      }
      onRemoved();
    } catch {
      onError(contactErrorMessage({ code: 'UPSTREAM_UNAVAILABLE' }));
      setBusy(false);
    }
  }

  return (
    <li className="grid gap-1 rounded-md border bg-card px-3 py-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="min-w-0 break-words">
          <span className="font-medium">{contactTitle(contact)}</span>
          {contact.role && <span className="text-muted-foreground"> · {contact.role}</span>}
        </p>
        <div className="flex items-center gap-1">
          {confirming ? (
            <>
              <span className="t-small">Remover?</span>
              <Button variant="destructive" size="xs" disabled={busy} onClick={remove}>
                Remover
              </Button>
              <Button
                variant="ghost"
                size="xs"
                disabled={busy}
                onClick={() => setConfirming(false)}
              >
                Cancelar
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" size="xs" disabled={disabled} onClick={onEdit}>
                Editar
              </Button>
              <Button
                variant="ghost"
                size="xs"
                disabled={disabled}
                onClick={() => setConfirming(true)}
              >
                Remover
              </Button>
            </>
          )}
        </div>
      </div>
      {(contact.email || linkedin) && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {contact.email && (
            <a
              href={`mailto:${contact.email}`}
              className="inline-flex min-w-0 items-center gap-1 break-all text-primary underline-offset-4 hover:underline"
            >
              <Mail className="size-3.5 shrink-0" aria-hidden />
              {contact.email}
            </a>
          )}
          {linkedin && (
            <a
              href={linkedin}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
            >
              LinkedIn
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
          )}
        </div>
      )}
      {contact.notes && <p className="text-sm whitespace-pre-wrap">{contact.notes}</p>}
    </li>
  );
}

// The same mini-form adds (contact null) and edits a contact.
function ContactEditor({
  applicationId,
  contact,
  onDone,
  onCancel,
  onGone,
}: {
  applicationId: number;
  contact: Contact | null;
  onDone: () => void;
  onCancel: () => void;
  // The contact or the application no longer exists.
  onGone: (message: string) => void;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ContactForm>({
    resolver: zodResolver(ContactFormSchema),
    defaultValues: contact ? contactToForm(contact) : EMPTY_CONTACT_FORM,
  });

  async function onSubmit(values: ContactForm) {
    setError(null);
    let res: Response;
    try {
      res = await fetch(
        contact ? `/api/contacts/${contact.id}` : `/api/applications/${applicationId}/contacts`,
        {
          method: contact ? 'PATCH' : 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(contactFormToBody(values)),
        },
      );
    } catch {
      setError(contactErrorMessage({ code: 'UPSTREAM_UNAVAILABLE' }));
      return;
    }
    if (res.status === 401) {
      router.push('/login');
      return;
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { reason?: string; code?: string };
      if (res.status === 404) onGone(contactErrorMessage(body));
      else setError(contactErrorMessage(body));
      return;
    }
    onDone();
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      aria-label={contact ? 'Editar contato' : 'Novo contato'}
      className="grid gap-3 rounded-md border bg-card p-3"
    >
      <ContactFieldset
        idPrefix={`contact-${applicationId}-${contact?.id ?? 'new'}`}
        register={(field) => register(field)}
        errors={{
          name: errors.name?.message,
          role: errors.role?.message,
          email: errors.email?.message,
          linkedinUrl: errors.linkedinUrl?.message,
          notes: errors.notes?.message,
        }}
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={isSubmitting}>
          {isSubmitting ? 'Salvando…' : 'Salvar contato'}
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={isSubmitting} onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
