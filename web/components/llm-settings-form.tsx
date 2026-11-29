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
import { llmSettingsErrorMessage, PROVIDER_LABEL } from '@/lib/labels';
import {
  type LlmProviderModels,
  type LlmSettings,
  type LlmSettingsForm as FormValues,
  LlmSettingsFormSchema,
} from '@/lib/llm-settings';

type Result = { kind: 'success' | 'error'; message: string };

type Props = { settings: LlmSettings | null; providers: LlmProviderModels[] };

export function LlmSettingsForm({ settings, providers }: Props) {
  const router = useRouter();
  // Updated from the PUT response, so the page needs no refresh after saving.
  const [saved, setSaved] = useState(settings);
  const [result, setResult] = useState<Result | null>(null);

  const modelsFor = (provider: string) =>
    providers.find((p) => p.provider === provider)?.models ?? [];
  const initialProvider = settings?.provider ?? providers[0]?.provider ?? '';

  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(LlmSettingsFormSchema),
    defaultValues: {
      provider: initialProvider,
      // A saved model may have been dropped from the fixed list since it was saved.
      model:
        settings && modelsFor(initialProvider).includes(settings.model)
          ? settings.model
          : (modelsFor(initialProvider)[0] ?? ''),
      apiKey: '',
    },
  });

  const provider = useWatch({ control, name: 'provider' });
  // A saved key belongs to its provider, so it can only be kept for that provider.
  const canKeepKey = saved?.provider === provider;

  async function onSubmit({ provider, model, apiKey }: FormValues) {
    setResult(null);
    if (!apiKey && !canKeepKey) {
      setError('apiKey', { message: 'Informe a chave de API.' });
      return;
    }

    let res: Response;
    try {
      res = await fetch('/api/settings/llm', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ provider, model, ...(apiKey ? { apiKey } : {}) }),
      });
    } catch {
      setResult({
        kind: 'error',
        message: llmSettingsErrorMessage({ code: 'UPSTREAM_UNAVAILABLE' }),
      });
      return;
    }
    if (res.status === 401) {
      router.push('/login');
      return;
    }
    const body: unknown = await res.json().catch(() => ({}));
    if (!res.ok) {
      setResult({ kind: 'error', message: llmSettingsErrorMessage(body as { reason?: string }) });
      return;
    }

    setSaved(body as LlmSettings);
    reset({ provider, model, apiKey: '' });
    setResult({ kind: 'success', message: 'Configuração salva.' });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
      <div className="grid gap-1.5">
        <Label htmlFor="provider">Provedor</Label>
        <Controller
          control={control}
          name="provider"
          render={({ field }) => (
            <Select
              items={providers.map((p) => ({
                value: p.provider,
                label: PROVIDER_LABEL[p.provider] ?? p.provider,
              }))}
              value={field.value}
              onValueChange={(value) => {
                if (!value || value === field.value) return;
                field.onChange(value);
                // A key belongs to one provider: never send it to another.
                setValue('apiKey', '');
                clearErrors('apiKey');
                // Back on the saved provider, restore its saved model.
                const models = modelsFor(value);
                const keep = value === saved?.provider && models.includes(saved.model);
                setValue('model', keep ? saved.model : (models[0] ?? ''));
              }}
            >
              <SelectTrigger id="provider" className="w-full" onBlur={field.onBlur}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {providers.map((p) => (
                  <SelectItem key={p.provider} value={p.provider}>
                    {PROVIDER_LABEL[p.provider] ?? p.provider}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="model">Modelo</Label>
        <Controller
          control={control}
          name="model"
          render={({ field }) => (
            <Select value={field.value} onValueChange={(value) => value && field.onChange(value)}>
              <SelectTrigger
                id="model"
                className="w-full"
                aria-invalid={!!errors.model}
                onBlur={field.onBlur}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {modelsFor(provider).map((model) => (
                  <SelectItem key={model} value={model}>
                    {model}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
        {errors.model && <p className="text-sm text-destructive">{errors.model.message}</p>}
      </div>

      <div className="grid gap-1.5">
        <FormField
          id="apiKey"
          label="Chave de API"
          type="password"
          // Browsers ignore "off" on password inputs and could fill in the Shiori
          // login password, which would then be sent to the provider.
          autoComplete="new-password"
          data-1p-ignore
          data-lpignore="true"
          data-bwignore
          placeholder={canKeepKey ? `••••${saved.apiKeyLast4}` : undefined}
          error={errors.apiKey?.message}
          {...register('apiKey')}
        />
        {canKeepKey && (
          <p className="text-sm text-muted-foreground">
            Chave atual termina em {saved.apiKeyLast4}. Deixe em branco para mantê-la.
          </p>
        )}
      </div>

      {result && (
        <p
          className={
            result.kind === 'error' ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'
          }
          role="status"
        >
          {result.message}
        </p>
      )}
      <Button type="submit" disabled={isSubmitting} className="justify-self-start">
        {isSubmitting ? 'Validando…' : 'Salvar'}
      </Button>
    </form>
  );
}
