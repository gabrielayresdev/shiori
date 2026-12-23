import type { UseFormRegisterReturn } from 'react-hook-form';
import { FormField } from '@/components/form-field';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { ContactField } from '@/lib/contacts';

type Props = {
  // Unique per contact on the page (ids of the inputs).
  idPrefix: string;
  register: (field: ContactField) => UseFormRegisterReturn;
  errors: Partial<Record<ContactField, string>>;
};

// RF12: the contact fields, shared by the import review form (one per contact)
// and the contact editor in the details.
export function ContactFieldset({ idPrefix, register, errors }: Props) {
  const id = (field: ContactField) => `${idPrefix}-${field}`;
  return (
    <div className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField id={id('name')} label="Nome" error={errors.name} {...register('name')} />
        <FormField
          id={id('role')}
          label="Cargo"
          placeholder="Tech Recruiter"
          error={errors.role}
          {...register('role')}
        />
        <FormField
          id={id('email')}
          label="Email"
          type="email"
          error={errors.email}
          {...register('email')}
        />
        <FormField
          id={id('linkedinUrl')}
          label="LinkedIn"
          placeholder="linkedin.com/in/…"
          error={errors.linkedinUrl}
          {...register('linkedinUrl')}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={id('notes')} className="t-small font-medium">
          Nota
        </Label>
        <Textarea
          id={id('notes')}
          rows={2}
          aria-invalid={!!errors.notes}
          aria-describedby={errors.notes ? `${id('notes')}-error` : undefined}
          {...register('notes')}
        />
        {errors.notes && (
          <p id={`${id('notes')}-error`} className="text-xs text-shu-text">
            {errors.notes}
          </p>
        )}
      </div>
    </div>
  );
}
