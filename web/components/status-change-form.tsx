'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { FormField } from '@/components/form-field';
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
import { type ApplicationExperiment, crossesStage } from '@/lib/experiments';
import {
  type Status,
  TRANSITIONS,
  type TransitionForm as FormValues,
  TransitionFormSchema,
} from '@/lib/job-data';
import { transitionErrorMessage, transitionLabel } from '@/lib/labels';

const NONE = 'none';

function isHalfTyped(id: string): boolean {
  const input = document.getElementById(id);
  return input instanceof HTMLInputElement && input.validity.badInput;
}

type Props = {
  applicationId: number;
  current: Status;
  // RF14: active experiments whose stage the change crosses get a variant select.
  experiments: ApplicationExperiment[];
  // Reloads the expanded area (status, timeline).
  onChanged: () => void;
};

// RF07: only the valid next statuses, an optional note and an explicit save,
// since a transition can't be undone.
export function StatusChangeForm({ applicationId, current, experiments, onChanged }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  // experimentId -> variantId (as a string), or NONE. Optional (D3).
  const [variants, setVariants] = useState<Record<number, string>>({});
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(TransitionFormSchema),
    defaultValues: { note: '', dueDate: '', dueTime: '' },
  });
  const ids = {
    to: `status-to-${applicationId}`,
    note: `status-note-${applicationId}`,
    dueDate: `status-due-date-${applicationId}`,
    dueTime: `status-due-time-${applicationId}`,
  };
  const items = TRANSITIONS[current].map((to) => ({
    value: to,
    label: transitionLabel(current, to),
  }));
  const chosen = useWatch({ control, name: 'to' });
  const dueDate = useWatch({ control, name: 'dueDate' });
  const staged = chosen
    ? experiments.filter((e) => e.status === 'active' && crossesStage(current, chosen, e.stage))
    : [];

  async function onSubmit(values: FormValues) {
    setError(null);
    // A half-typed date or time reads as '': only badInput tells it from empty.
    if (isHalfTyped(ids.dueDate)) {
      setFieldError('dueDate', { message: 'Data inválida.' });
      return;
    }
    if (values.dueDate && isHalfTyped(ids.dueTime)) {
      setFieldError('dueTime', { message: 'Horário inválido.' });
      return;
    }
    // Only the experiments of the chosen status: a choice made for another
    // status before switching is dropped.
    const assignments = experiments
      .filter((e) => e.status === 'active' && crossesStage(current, values.to, e.stage))
      .flatMap((e) => {
        const value = variants[e.id];
        return value && value !== NONE ? [{ experimentId: e.id, variantId: Number(value) }] : [];
      });
    let res: Response;
    try {
      res = await fetch(`/api/applications/${applicationId}/transitions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          to: values.to,
          ...(values.note ? { note: values.note } : {}),
          ...(assignments.length > 0 ? { assignments } : {}),
          ...(values.dueDate ? { dueDate: values.dueDate } : {}),
          ...(values.dueDate && values.dueTime ? { dueTime: values.dueTime } : {}),
        }),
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
      // The status or an experiment changed elsewhere: show the current state.
      if (json.reason === 'invalid_transition' || json.reason === 'invalid_assignment') onChanged();
      return;
    }
    reset({ note: '', dueDate: '', dueTime: '' });
    setVariants({});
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
      {staged.length > 0 && (
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">Experimentos (opcional)</legend>
          {staged.map((experiment) => {
            const items = [
              { value: NONE, label: 'Nenhuma' },
              ...experiment.variants.map((v) => ({ value: String(v.id), label: v.name })),
            ];
            const selectId = `status-experiment-${applicationId}-${experiment.id}`;
            return (
              <div
                key={experiment.id}
                className="flex flex-wrap items-center justify-between gap-2"
              >
                <Label htmlFor={selectId} className="font-normal">
                  {experiment.name}
                </Label>
                <Select
                  items={items}
                  value={variants[experiment.id] ?? NONE}
                  onValueChange={(value) =>
                    setVariants((prev) => ({ ...prev, [experiment.id]: value ?? NONE }))
                  }
                >
                  <SelectTrigger id={selectId} className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {items.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            );
          })}
        </fieldset>
      )}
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
      {/* RF18: the date of the step this change starts. */}
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField
          id={ids.dueDate}
          label="Data da etapa (opcional)"
          type="date"
          hint="Prazo de um teste, dia de uma entrevista…"
          error={errors.dueDate?.message}
          {...register('dueDate')}
        />
        <FormField
          id={ids.dueTime}
          label="Horário (opcional)"
          type="time"
          disabled={!dueDate}
          error={errors.dueTime?.message}
          {...register('dueTime')}
        />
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
