'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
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
  EXPERIMENT_STAGES,
  type ExperimentForm as FormValues,
  ExperimentFormSchema,
  MAX_VARIANTS,
} from '@/lib/experiments';
import { EXPERIMENT_STAGE_LABEL, experimentErrorMessage, NO_STAGE_LABEL } from '@/lib/labels';

const EMPTY: FormValues = {
  name: '',
  hypothesis: '',
  stage: 'applied',
  variants: [
    { name: 'A', description: '' },
    { name: 'B', description: '' },
  ],
};

const STAGE_ITEMS = [
  ...EXPERIMENT_STAGES.map((stage) => ({ value: stage, label: EXPERIMENT_STAGE_LABEL[stage] })),
  { value: '', label: NO_STAGE_LABEL },
];

// RF14: creates an experiment. Variants are fixed once created.
export function ExperimentForm({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    control,
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(ExperimentFormSchema), defaultValues: EMPTY });
  const variants = useFieldArray({ control, name: 'variants' });

  async function onSubmit(values: FormValues) {
    setError(null);
    let res: Response;
    try {
      res = await fetch('/api/experiments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: values.name,
          hypothesis: values.hypothesis || null,
          stage: values.stage || null,
          variants: values.variants.map((v) => ({
            name: v.name,
            description: v.description || null,
          })),
        }),
      });
    } catch {
      setError(experimentErrorMessage({ code: 'UPSTREAM_UNAVAILABLE' }));
      return;
    }
    if (res.status === 401) {
      router.push('/login');
      return;
    }
    if (!res.ok) {
      setError(experimentErrorMessage(await res.json().catch(() => ({}))));
      return;
    }
    onDone();
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
      <div className="grid gap-1.5">
        <Label htmlFor="experiment-name">Nome</Label>
        <Input
          id="experiment-name"
          placeholder="Ex.: Currículo: manual vs IA"
          aria-invalid={!!errors.name}
          {...register('name')}
        />
        {errors.name && <p className="text-sm text-destructive">{errors.name.message}</p>}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="experiment-hypothesis">Hipótese (opcional)</Label>
        <Textarea
          id="experiment-hypothesis"
          rows={2}
          placeholder="Ex.: o currículo gerado por IA tem mais retorno na triagem"
          aria-invalid={!!errors.hypothesis}
          {...register('hypothesis')}
        />
        {errors.hypothesis && (
          <p className="text-sm text-destructive">{errors.hypothesis.message}</p>
        )}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="experiment-stage">Etapa</Label>
        <Controller
          control={control}
          name="stage"
          render={({ field }) => (
            <Select
              items={STAGE_ITEMS}
              value={field.value}
              onValueChange={(value) => field.onChange(value ?? '')}
            >
              <SelectTrigger id="experiment-stage" className="w-full sm:w-64" onBlur={field.onBlur}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STAGE_ITEMS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
        <p className="text-xs text-muted-foreground">
          A variante é escolhida ao mudar a vaga para essa etapa. Sem etapa, você atribui pelos
          detalhes da vaga. Os resultados contam a partir dela.
        </p>
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-1.5 text-sm font-medium">Variantes</legend>
        {variants.fields.map((field, index) => (
          <div key={field.id} className="grid gap-1">
            <div className="flex items-start gap-2">
              <Input
                aria-label={`Nome da variante ${index + 1}`}
                placeholder="Nome"
                className="w-32 shrink-0"
                aria-invalid={!!errors.variants?.[index]?.name}
                {...register(`variants.${index}.name`)}
              />
              <Input
                aria-label={`Descrição da variante ${index + 1}`}
                placeholder="Descrição (opcional), ex.: CV gerado por IA"
                aria-invalid={!!errors.variants?.[index]?.description}
                {...register(`variants.${index}.description`)}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remover variante ${index + 1}`}
                disabled={variants.fields.length <= 2}
                onClick={() => variants.remove(index)}
              >
                <X />
              </Button>
            </div>
            {(errors.variants?.[index]?.name || errors.variants?.[index]?.description) && (
              <p className="text-sm text-destructive">
                {errors.variants[index]?.name?.message ??
                  errors.variants[index]?.description?.message}
              </p>
            )}
          </div>
        ))}
        {errors.variants?.root && (
          <p className="text-sm text-destructive">{errors.variants.root.message}</p>
        )}
        {errors.variants?.message && (
          <p className="text-sm text-destructive">{errors.variants.message}</p>
        )}
        {variants.fields.length < MAX_VARIANTS && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="justify-self-start"
            onClick={() =>
              variants.append({ name: nextVariantName(getValues('variants')), description: '' })
            }
          >
            <Plus />
            Variante
          </Button>
        )}
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Criando…' : 'Criar experimento'}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

// The first letter not used by a current variant (A, B, C...).
function nextVariantName(current: { name: string }[]): string {
  const used = new Set(current.map((v) => v.name.trim().toUpperCase()));
  for (let code = 65; code < 91; code++) {
    const letter = String.fromCharCode(code);
    if (!used.has(letter)) return letter;
  }
  return '';
}
