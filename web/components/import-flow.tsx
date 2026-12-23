'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { JobForm } from '@/components/job-form';
import { Button } from '@/components/ui/button';
import { applicationHref } from '@/lib/anchors';
import { readImportHandoff } from '@/lib/bookmarklet';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { type ExtractResult, type JobData, MAX_RAW_TEXT } from '@/lib/job-data';
import { extractErrorMessage } from '@/lib/labels';

// Fetch errors: the page could not be read, so the user can paste the text.
const PASTE_REASONS = new Set(['blocked', 'empty', 'not_found', 'unreachable']);
const SETTINGS_REASONS = new Set(['llm_not_configured', 'invalid_api_key', 'llm_config_invalid']);

// Same limit as the API. Checked on submit, not with maxLength: the browser
// would cut a pasted link and could lose the job id.
const MAX_URL = 2048;

type State =
  | { kind: 'url' }
  | { kind: 'loading'; pasted: boolean }
  | { kind: 'review'; data: JobData; text: string }
  | { kind: 'paste'; reason: string }
  | { kind: 'manual'; text?: string }
  | { kind: 'duplicate'; applicationId: number }
  | { kind: 'settings'; reason: string }
  // `pasted`: the failed attempt used pasted text, so the paste form stays.
  | { kind: 'error'; message: string; pasted: boolean };

export function ImportFlow() {
  const router = useRouter();
  const [url, setUrl] = useState('');
  const [pastedText, setPastedText] = useState('');
  const [state, setState] = useState<State>({ kind: 'url' });
  const handoffRead = useRef(false);

  async function extract(jobUrl: string, text?: string) {
    if (jobUrl.trim().length > MAX_URL) {
      const message = extractErrorMessage({ reason: 'url_too_long' });
      setState({ kind: 'error', message, pasted: !!text });
      return;
    }
    setState({ kind: 'loading', pasted: !!text });
    let res: Response;
    try {
      res = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: jobUrl.trim(), ...(text ? { text } : {}) }),
      });
    } catch {
      setState({
        kind: 'error',
        message: extractErrorMessage({ code: 'UPSTREAM_UNAVAILABLE' }),
        pasted: !!text,
      });
      return;
    }
    if (res.status === 401) {
      router.push('/login');
      return;
    }
    const body = (await res.json().catch(() => ({}))) as Partial<ExtractResult> & {
      reason?: string;
      code?: string;
      applicationId?: number;
    };
    if (res.ok && body.data) {
      setState({ kind: 'review', data: body.data, text: body.text ?? '' });
      return;
    }
    const reason = body.reason ?? '';
    if (res.status === 409 && body.applicationId !== undefined) {
      setState({ kind: 'duplicate', applicationId: body.applicationId });
    } else if (SETTINGS_REASONS.has(reason)) {
      setState({ kind: 'settings', reason });
    } else if (PASTE_REASONS.has(reason)) {
      setState({ kind: 'paste', reason });
    } else if (reason === 'extraction_failed') {
      // The job text (fetched or pasted) is still worth keeping with the application.
      setState({ kind: 'manual', text: (body.text ?? text)?.slice(0, MAX_RAW_TEXT) });
    } else {
      setState({ kind: 'error', message: extractErrorMessage(body), pasted: !!text });
    }
  }

  // The bookmarklet (Settings) opens /import#url=…&text=… from the job page.
  // Any site could open such a link, so it only fills the form: extraction
  // (which spends the user's LLM quota) waits for a click. The ref keeps
  // Strict Mode from reading it twice.
  useEffect(() => {
    if (handoffRead.current) return;
    handoffRead.current = true;
    const handoff = readImportHandoff(window.location.hash);
    if (!handoff) return;
    // Drop the fragment so a reload doesn't fill the form again.
    window.history.replaceState(null, '', window.location.pathname);
    /* eslint-disable react-hooks/set-state-in-effect -- one-time read of the URL fragment */
    setUrl(handoff.url);
    if (handoff.text) {
      setPastedText(handoff.text);
      setState({ kind: 'paste', reason: handoff.url ? 'handoff' : 'handoff_no_url' });
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  function onUrlSubmit(event: FormEvent) {
    event.preventDefault();
    if (!url.trim()) return;
    // Enter in the URL field while pasting (a link corrected after a handoff)
    // extracts the text instead of discarding it.
    if (state.kind === 'paste' || (state.kind === 'error' && state.pasted)) {
      if (pastedText.trim()) void extract(url, pastedText.trim());
      return;
    }
    setPastedText('');
    void extract(url);
  }

  function onPasteSubmit(event: FormEvent) {
    event.preventDefault();
    // The URL can be empty after a handoff: link too long, or a search page.
    if (!url.trim() || !pastedText.trim()) return;
    void extract(url, pastedText.trim());
  }

  const loading = state.kind === 'loading';
  // Once there is a result, the URL is fixed; "Importar outra" starts over.
  const pasting =
    state.kind === 'paste' ||
    ((state.kind === 'loading' || state.kind === 'error') && state.pasted);
  const urlLocked = !(state.kind === 'url' || (state.kind === 'error' && !state.pasted));
  // While pasting, the URL can still be corrected (an invalid link from the
  // bookmarklet) without losing the text; the paste form sends the current one.
  const urlEditable = !urlLocked || state.kind === 'paste' || (state.kind === 'error' && state.pasted);

  return (
    <div className="grid gap-6">
      <form onSubmit={onUrlSubmit} className="grid gap-1.5">
        <Label htmlFor="job-url">Link da vaga</Label>
        <div className="flex gap-2">
          <Input
            id="job-url"
            type="url"
            inputMode="url"
            placeholder="https://www.linkedin.com/jobs/view/..."
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            disabled={!urlEditable}
            required
          />
          {urlLocked ? (
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={() => {
                setUrl('');
                setPastedText('');
                setState({ kind: 'url' });
              }}
            >
              Importar outra
            </Button>
          ) : (
            <Button type="submit">Importar</Button>
          )}
        </div>
      </form>

      {state.kind === 'loading' && (
        <p className="text-sm text-muted-foreground" role="status">
          {state.pasted ? 'Lendo o texto da vaga…' : 'Buscando e lendo a vaga…'} Isso pode levar
          alguns segundos.
        </p>
      )}

      {state.kind === 'error' && (
        <p className="text-sm text-destructive" role="status">
          {state.message}
        </p>
      )}

      {state.kind === 'duplicate' && (
        <p className="text-sm" role="status">
          Você já salvou esta vaga.{' '}
          {/* A plain link: a full navigation makes :target highlight the item. */}
          <a href={applicationHref(state.applicationId)} className="underline underline-offset-4">
            Ver candidatura
          </a>
        </p>
      )}

      {state.kind === 'settings' && (
        <p className="text-sm" role="status">
          {extractErrorMessage({ reason: state.reason })}{' '}
          <Link href="/settings" className="underline underline-offset-4">
            Ir para as configurações
          </Link>
        </p>
      )}

      {pasting && (
        <form onSubmit={onPasteSubmit} className="grid gap-2">
          {state.kind === 'paste' && (
            <p className="text-sm text-muted-foreground" role="status">
              {extractErrorMessage({ reason: state.reason })}
            </p>
          )}
          <Label htmlFor="job-text">Texto da vaga</Label>
          <Textarea
            id="job-text"
            rows={10}
            className="max-h-96"
            placeholder="Cole aqui o texto da vaga"
            value={pastedText}
            onChange={(event) => setPastedText(event.target.value)}
            maxLength={50_000}
            disabled={loading}
          />
          <Button
            type="submit"
            disabled={loading || !pastedText.trim() || !url.trim()}
            className="justify-self-start"
          >
            Extrair dados
          </Button>
        </form>
      )}

      {state.kind === 'review' && (
        <div className="grid gap-4">
          <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
            Confira os campos antes de salvar. A extração automática pode errar.
          </p>
          <JobForm
            url={url.trim()}
            initial={state.data}
            rawText={state.text}
            onDuplicate={(applicationId) => setState({ kind: 'duplicate', applicationId })}
          />
        </div>
      )}

      {state.kind === 'manual' && (
        <div className="grid gap-4">
          <p className="text-sm text-muted-foreground" role="status">
            {extractErrorMessage({ reason: 'extraction_failed' })}
          </p>
          <JobForm
            url={url.trim()}
            initial={null}
            rawText={state.text}
            onDuplicate={(applicationId) => setState({ kind: 'duplicate', applicationId })}
          />
        </div>
      )}
    </div>
  );
}
