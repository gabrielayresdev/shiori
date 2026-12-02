'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { ApplicationExperiment } from '@/lib/experiments';
import { EXPERIMENT_STATUS_LABEL, experimentErrorMessage } from '@/lib/labels';

const NONE = 'none';

// RF14, D6: assign, change or remove the variant of each experiment from the
// application details. Saves on change; any stage, closed experiments too.
export function ApplicationExperiments({
  applicationId,
  experiments,
  onChanged,
}: {
  applicationId: number;
  experiments: ApplicationExperiment[];
  onChanged: () => void;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (experiments.length === 0) return null;

  async function save(experimentId: number, value: string) {
    setSaving(experimentId);
    setError(null);
    const url = `/api/applications/${applicationId}/experiments/${experimentId}`;
    try {
      const res =
        value === NONE
          ? await fetch(url, { method: 'DELETE' })
          : await fetch(url, {
              method: 'PUT',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ variantId: Number(value) }),
            });
      if (res.status === 401) {
        router.push('/login');
        return;
      }
      if (!res.ok) setError(experimentErrorMessage(await res.json().catch(() => ({}))));
      onChanged();
    } catch {
      setError(experimentErrorMessage({ code: 'UPSTREAM_UNAVAILABLE' }));
    } finally {
      setSaving(null);
    }
  }

  return (
    <section aria-label="Experimentos" className="grid gap-2">
      <h3 className="text-sm font-medium">Experimentos</h3>
      {experiments.map((experiment) => {
        const items = [
          { value: NONE, label: 'Nenhuma' },
          ...experiment.variants.map((v) => ({ value: String(v.id), label: v.name })),
        ];
        const selectId = `experiment-${applicationId}-${experiment.id}`;
        return (
          <div key={experiment.id} className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={selectId} className="flex items-center gap-2 text-sm">
              {experiment.name}
              {experiment.status === 'closed' && (
                <Badge variant="secondary">{EXPERIMENT_STATUS_LABEL.closed}</Badge>
              )}
            </label>
            <Select
              items={items}
              value={experiment.variantId === null ? NONE : String(experiment.variantId)}
              onValueChange={(value) => value && save(experiment.id, value)}
              disabled={saving !== null}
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
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
