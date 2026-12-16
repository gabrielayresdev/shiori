'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { CopyButton } from '@/components/copy-button';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { formatDateTime, relativeTime } from '@/lib/format';
import { mcpKeyErrorMessage } from '@/lib/labels';
import {
  type CreatedMcpKey,
  type McpKey,
  type McpKeyForm as FormValues,
  McpKeyFormSchema,
} from '@/lib/mcp-keys';

type Props = { serverUrl: string; keys: McpKey[]; now: number };

// RF17: the MCP server address and the user's personal keys. A new key is
// shown once, here; after that only its last 4 characters.
export function McpKeysCard({ serverUrl, keys, now }: Props) {
  const router = useRouter();
  // The new key and the list it was created against. Once the list reloads
  // (router.refresh) without it (revoked, or a password change revoked every
  // key), the secret block goes away too.
  const [fresh, setFresh] = useState<{ created: CreatedMcpKey; listBefore: McpKey[] } | null>(null);
  const created =
    fresh && (fresh.listBefore === keys || keys.some((key) => key.id === fresh.created.key.id))
      ? fresh.created
      : null;
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(McpKeyFormSchema), defaultValues: { name: '' } });

  async function onSubmit({ name }: FormValues) {
    setError(null);
    let res: Response;
    try {
      res = await fetch('/api/settings/mcp-keys', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name }),
      });
    } catch {
      setError(mcpKeyErrorMessage({ code: 'UPSTREAM_UNAVAILABLE' }));
      return;
    }
    if (res.status === 401) {
      router.push('/login');
      return;
    }
    const body: unknown = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(mcpKeyErrorMessage(body as { reason?: string; code?: string }));
      return;
    }
    setFresh({ created: body as CreatedMcpKey, listBefore: keys });
    reset({ name: '' });
    router.refresh();
  }

  return (
    <div className="grid gap-5">
      <div className="grid gap-1.5">
        <span className="t-small font-medium">Endereço do servidor</span>
        <div className="flex items-center gap-1 rounded-lg border bg-sunken px-2.5 py-1">
          <code className="min-w-0 flex-1 truncate text-xs">{serverUrl}</code>
          <CopyButton text={serverUrl} label="Copiar endereço" copiedLabel="Endereço copiado" />
        </div>
      </div>

      {created && (
        <div className="grid gap-1.5 rounded-lg border border-primary/20 bg-primary-soft p-3">
          <span className="t-small font-medium">Chave “{created.key.name}” criada</span>
          <div className="flex items-center gap-1 rounded-md border bg-card px-2.5 py-1">
            <code className="min-w-0 flex-1 text-xs break-all">{created.secret}</code>
            <CopyButton text={created.secret} label="Copiar chave" copiedLabel="Chave copiada" />
          </div>
          <p className="text-xs text-muted-foreground">
            Copie agora: ela não será mostrada de novo. No cliente, envie no header{' '}
            <code>Authorization: Bearer</code>.
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="justify-self-start"
            onClick={() => setFresh(null)}
          >
            Já copiei
          </Button>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="grid gap-3" noValidate>
        <FormField
          id="mcp-key-name"
          label="Nova chave"
          placeholder="Ex.: Claude Code"
          maxLength={100}
          autoComplete="off"
          error={errors.name?.message}
          hint="O nome aparece no histórico das vagas salvas com esta chave."
          {...register('name')}
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={isSubmitting} className="justify-self-start">
          {isSubmitting ? 'Criando…' : 'Criar chave'}
        </Button>
      </form>

      {keys.length === 0 ? (
        <p className="t-small text-muted-foreground">Nenhuma chave ainda.</p>
      ) : (
        <ul className="grid divide-y border-y">
          {keys.map((key) => (
            <McpKeyRow key={key.id} mcpKey={key} now={now} />
          ))}
        </ul>
      )}
    </div>
  );
}

function McpKeyRow({ mcpKey, now }: { mcpKey: McpKey; now: number }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function revoke() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/settings/mcp-keys/${mcpKey.id}`, { method: 'DELETE' });
      if (res.status === 401) {
        router.push('/login');
        return;
      }
      // 404: already revoked (another tab), which is what the user wanted.
      if (!res.ok && res.status !== 404) {
        setError(mcpKeyErrorMessage(await res.json().catch(() => ({}))));
        setBusy(false);
        return;
      }
      // busy stays on until the refresh removes the row, so no second click.
      router.refresh();
    } catch {
      setError(mcpKeyErrorMessage({ code: 'UPSTREAM_UNAVAILABLE' }));
      setBusy(false);
    }
  }

  return (
    <li className="grid gap-2 py-3">
      <div className="flex items-start gap-3">
        <div className="grid min-w-0 flex-1 gap-0.5">
          <span className="truncate font-medium">
            {mcpKey.name} <span className="num text-xs text-muted-foreground">…{mcpKey.last4}</span>
          </span>
          <span className="text-xs text-muted-foreground">
            Criada{' '}
            <time dateTime={mcpKey.createdAt} title={formatDateTime(mcpKey.createdAt)}>
              {relativeTime(new Date(mcpKey.createdAt).getTime(), now)}
            </time>
            {' · '}
            {mcpKey.lastUsedAt ? (
              <>
                usada{' '}
                <time dateTime={mcpKey.lastUsedAt} title={formatDateTime(mcpKey.lastUsedAt)}>
                  {relativeTime(new Date(mcpKey.lastUsedAt).getTime(), now)}
                </time>
              </>
            ) : (
              'nunca usada'
            )}
          </span>
        </div>
        {!confirming && (
          <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
            Revogar
          </Button>
        )}
      </div>
      {confirming && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm">
            Revogar a chave? Os clientes que a usam param de funcionar na hora.
          </span>
          <Button variant="destructive" size="sm" disabled={busy} onClick={revoke}>
            Revogar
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
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </li>
  );
}
