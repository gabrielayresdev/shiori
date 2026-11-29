'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { type Control, Controller, useForm } from 'react-hook-form';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
  type JobData,
  type JobForm as FormValues,
  JobFormSchema,
  jobDataToForm,
  parseStack,
} from '@/lib/job-data';
import { CONTRACT_LABEL, extractErrorMessage, REMOTE_LABEL, SENIORITY_LABEL } from '@/lib/labels';

type Props = {
  url: string;
  // Pre-filled by the extraction; null for manual entry.
  initial: JobData | null;
  // The job text sent to the LLM, saved with the application.
  rawText?: string;
  onDuplicate: (applicationId: number) => void;
};

export function JobForm({ url, initial, rawText, onDuplicate }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(JobFormSchema),
    defaultValues: jobDataToForm(initial),
  });

  async function onSubmit(values: FormValues) {
    setError(null);
    const body = {
      url,
      company: values.company,
      title: values.title,
      seniority: values.seniority || null,
      contract: values.contract || null,
      remote: values.remote || null,
      location: values.location || null,
      stack: parseStack(values.stack),
      deadline: values.deadline || null,
      ...(values.notes ? { notes: values.notes } : {}),
      ...(rawText ? { rawText } : {}),
    };

    let res: Response;
    try {
      res = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch {
      setError(extractErrorMessage({ code: 'UPSTREAM_UNAVAILABLE' }));
      return;
    }
    if (res.status === 401) {
      router.push('/login');
      return;
    }
    const json = (await res.json().catch(() => ({}))) as {
      id?: number;
      reason?: string;
      code?: string;
      applicationId?: number;
    };
    if (res.status === 409 && json.applicationId !== undefined) {
      onDuplicate(json.applicationId);
      return;
    }
    if (!res.ok || json.id === undefined) {
      setError(extractErrorMessage(json));
      return;
    }
    // A full navigation, so the list is fresh and :target highlights the new item.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- :target needs a real navigation
    window.location.assign(`/#app-${json.id}`);
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
      <div className="grid gap-1.5">
        <Label htmlFor="url">Link da vaga</Label>
        <Input id="url" value={url} readOnly className="text-muted-foreground" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="company"
          label="Empresa"
          error={errors.company?.message}
          {...register('company')}
        />
        <FormField id="title" label="Cargo" error={errors.title?.message} {...register('title')} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <EnumSelect
          control={control}
          name="seniority"
          label="Senioridade"
          labels={SENIORITY_LABEL}
        />
        <EnumSelect control={control} name="contract" label="Contrato" labels={CONTRACT_LABEL} />
        <EnumSelect control={control} name="remote" label="Modelo" labels={REMOTE_LABEL} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="location"
          label="Local"
          error={errors.location?.message}
          {...register('location')}
        />
        <FormField
          id="deadline"
          label="Prazo de inscrição"
          type="date"
          error={errors.deadline?.message}
          {...register('deadline')}
        />
      </div>
      <FormField
        id="stack"
        label="Stack (separada por vírgula)"
        placeholder="TypeScript, Node.js, PostgreSQL"
        error={errors.stack?.message}
        {...register('stack')}
      />
      <div className="grid gap-1.5">
        <Label htmlFor="notes">Notas</Label>
        <Textarea id="notes" rows={3} aria-invalid={!!errors.notes} {...register('notes')} />
        {errors.notes && <p className="text-sm text-destructive">{errors.notes.message}</p>}
      </div>

      {error && (
        <p className="text-sm text-destructive" role="status">
          {error}
        </p>
      )}
      <Button type="submit" disabled={isSubmitting} className="justify-self-start">
        {isSubmitting ? 'Salvando…' : 'Salvar candidatura'}
      </Button>
    </form>
  );
}

// Select values can't be empty strings, so "not informed" uses a sentinel.
const NONE = 'none';

type EnumField = 'seniority' | 'contract' | 'remote';

function EnumSelect({
  control,
  name,
  label,
  labels,
}: {
  control: Control<FormValues>;
  name: EnumField;
  label: string;
  labels: Record<string, string>;
}) {
  const items = [
    { value: NONE, label: 'Não informado' },
    ...Object.entries(labels).map(([value, text]) => ({ value, label: text })),
  ];
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <Select
            items={items}
            value={field.value || NONE}
            onValueChange={(value) => field.onChange(!value || value === NONE ? '' : value)}
          >
            <SelectTrigger id={name} className="w-full" onBlur={field.onBlur}>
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
        )}
      />
    </div>
  );
}
