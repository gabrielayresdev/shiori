'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { deleteErrorMessage } from '@/lib/labels';

// RF15: deletes the application for good, after an inline confirmation. The
// list and the activity chart reload from the server (the row disappears).
export function DeleteApplication({ applicationId }: { applicationId: number }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/applications/${applicationId}`, { method: 'DELETE' });
      if (res.status === 401) {
        router.push('/login');
        return;
      }
      // 404: already gone (another tab), which is what the user wanted.
      if (!res.ok && res.status !== 404) {
        setError(deleteErrorMessage(await res.json().catch(() => ({}))));
        setBusy(false);
        return;
      }
      // busy stays on until the refresh unmounts the row, so no second click.
      router.refresh();
    } catch {
      setError(deleteErrorMessage({ code: 'UPSTREAM_UNAVAILABLE' }));
      setBusy(false);
    }
  }

  return (
    <div className="grid justify-items-start gap-2 border-t pt-4">
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm">
            Excluir a candidatura, o histórico, os contatos e as variantes atribuídas? Não dá para
            desfazer.
          </span>
          <Button variant="destructive" size="sm" disabled={busy} onClick={remove}>
            Excluir
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => {
              setConfirming(false);
              setError(null);
            }}
          >
            Cancelar
          </Button>
        </div>
      ) : (
        <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
          Excluir candidatura
        </Button>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
