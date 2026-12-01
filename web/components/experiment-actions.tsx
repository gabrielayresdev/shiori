'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { ExperimentStatus } from '@/lib/experiments';
import { experimentErrorMessage } from '@/lib/labels';

// RF14, D10: close/reopen and delete (with an inline confirmation).
export function ExperimentActions({ id, status }: { id: number; status: ExperimentStatus }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function call(init: RequestInit): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/experiments/${id}`, init);
      if (res.status === 401) {
        router.push('/login');
        return false;
      }
      if (!res.ok) {
        setError(experimentErrorMessage(await res.json().catch(() => ({}))));
        return false;
      }
      return true;
    } catch {
      setError(experimentErrorMessage({ code: 'UPSTREAM_UNAVAILABLE' }));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function toggleStatus() {
    const ok = await call({
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: status === 'active' ? 'closed' : 'active' }),
    });
    if (ok) router.refresh();
  }

  async function remove() {
    if (await call({ method: 'DELETE' })) {
      router.push('/experiments');
      router.refresh();
    }
  }

  return (
    <div className="grid justify-items-end gap-2">
      {confirming ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className="text-sm">Excluir o experimento e as atribuições? As vagas ficam.</span>
          <Button variant="destructive" size="sm" disabled={busy} onClick={remove}>
            Excluir
          </Button>
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => setConfirming(false)}>
            Cancelar
          </Button>
        </div>
      ) : (
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={busy} onClick={toggleStatus}>
            {status === 'active' ? 'Encerrar' : 'Reabrir'}
          </Button>
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => setConfirming(true)}>
            Excluir
          </Button>
        </div>
      )}
      {status === 'active' && !confirming && (
        <p className="max-w-64 text-right text-xs text-muted-foreground">
          Encerre quando parar de se candidatar com ele. Os resultados continuam sendo atualizados.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
