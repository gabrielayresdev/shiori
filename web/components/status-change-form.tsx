'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  type Status,
  TRANSITIONS,
  type TransitionForm as FormValues,
  TransitionFormSchema,
} from '@/lib/job-data';
import { transitionErrorMessage, transitionLabel } from '@/lib/labels';

type Props = {
  applicationId: number;
  current: Status;
  // Reloads the expanded area (status, timeline).
  onChanged: () => void;
};

// RF07: only the valid next statuses, an optional note and an explicit save,
// since a transition can't be undone.
export function StatusChangeForm({ applicationId, current, onChanged }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(TransitionFormSchema),
    defaultValues: { note: '' },
  });
  const ids = { to: `status-to-${applicationId}`, note: `status-note-${applicationId}` };
  const items = TRANSITIONS[current].map((to) => ({
    value: to,
    label: transitionLabel(current, to),
  }));
  const chosen = useWatch({ control, name: 'to' });

  async function onSubmit(values: FormValues) {
    setError(null);
    let res: Response;
    try {
      res = await fetch(`/api/applications/${applicationId}/transitions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ to: values.to, ...(values.note ? { note: values.note } : {}) }),
      });
    } catch {
      setError(transitionErrorMessage({ code: 'UPSTREAM_UNAVAILABLE' }));
      return;
    }
    if (res.status === 401) {
      router.push('/login');
      return;
    }
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { reason?: string; code?: string };
      setError(transitionErrorMessage(json));
      // The status changed elsewhere: show the current one.
      if (json.reason === 'invalid_transition') onChanged();
      return;
    }
    reset({ note: '' });
    onChanged();
    // The list re-sorts and re-filters on the server (the row may move or leave).
    router.refresh();
  }

  if (items.length === 0) return null;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-3" noValidate>
      <div className="grid gap-1.5">
        <Label htmlFor={ids.to}>Mudar status</Label>
        <Controller
          control={control}
          name="to"
          render={({ field }) => (
            <Select
              items={items}
              value={field.value ?? null}
              onValueChange={(value) => field.onChange(value ?? undefined)}
            >
              <SelectTrigger
                id={ids.to}
                className="w-full"
                onBlur={field.onBlur}
                aria-invalid={!!errors.to}
              >
                <SelectValue placeholder="Escolha o novo status" />
              </SelectTrigger>
              <SelectContent>
                {items.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
        {errors.to && <p className="text-sm text-destructive">{errors.to.message}</p>}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={ids.note}>Anotação (opcional)</Label>
        <Textarea
          id={ids.note}
          rows={3}
          placeholder="Ex.: entrevista marcada pra 05/12 com o gestor"
          aria-invalid={!!errors.note}
          {...register('note')}
        />
        {errors.note && <p className="text-sm text-destructive">{errors.note.message}</p>}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={isSubmitting || !chosen} className="justify-self-start">
        {isSubmitting ? 'Salvando…' : 'Salvar'}
      </Button>
    </form>
  );
}
