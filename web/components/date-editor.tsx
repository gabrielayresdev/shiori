'use client';

import { Pencil } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type ReactNode, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { type Due, DueDateField, DueTimeField } from '@/lib/job-data';
import { dateEditErrorMessage } from '@/lib/labels';

type Props = {
  value: Due | null;
  // RF18: the step date has an optional time; the job deadline doesn't.
  withTime?: boolean;
  // Accessible name of the pencil button, e.g. "Editar data da etapa".
  editLabel: string;
  // PATCH target and body builder; the response only matters for errors.
  url: string;
  body: (value: Due | null) => Record<string, string | null>;
  // Called after a successful save (reload the details, refresh the list).
  onSaved: () => void;
  // What is shown when not editing.
  children: ReactNode;
};

// RF18: inline edit of a date, behind a pencil button. "Remover data" saves
// null; "Cancelar" drops the edit.
export function DateEditor({ value, withTime, editLabel, url, body, onSaved, children }: Props) {
  const router = useRouter();
  const id = useId();
  const dateRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function open() {
    setDate(value?.date ?? '');
    setTime(value?.time ?? '');
    setError(null);
    setEditing(true);
  }

  async function save(next: Due | null) {
    setError(null);
    setSaving(true);
    try {
      let res: Response;
      try {
        res = await fetch(url, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body(next)),
        });
      } catch {
        setError(dateEditErrorMessage({ code: 'UPSTREAM_UNAVAILABLE' }));
        return;
      }
      if (res.status === 401) {
        router.push('/login');
        return;
      }
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { reason?: string; code?: string };
        setError(dateEditErrorMessage(json));
        if (json.reason === 'event_not_found') onSaved();
        return;
      }
      setEditing(false);
      onSaved();
      // The list's deadline column and the 7-day filter run on the server.
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  function submit() {
    // A half-typed date or time reads as '': only badInput tells it from empty.
    if (dateRef.current?.validity.badInput) {
      setError('Data inválida.');
      return;
    }
    if (!date) {
      setError('Informe a data, ou use "Remover data".');
      return;
    }
    if (!DueDateField.safeParse(date).success) {
      setError('Data inválida.');
      return;
    }
    if (withTime && (timeRef.current?.validity.badInput || !DueTimeField.safeParse(time).success)) {
      setError('Horário inválido.');
      return;
    }
    void save({ date, time: withTime && time ? time : null });
  }

  if (!editing) {
    return (
      <span className="inline-flex items-center gap-1">
        {children}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground"
          aria-label={editLabel}
          onClick={open}
        >
          <Pencil />
        </Button>
      </span>
    );
  }

  // Not a <form>: it can sit inside the status form's area without nesting forms.
  return (
    <div
      className="grid gap-2 rounded-md border bg-card p-2"
      onKeyDown={(event) => {
        // Enter in a field saves; on a button it keeps the button's own action.
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
          event.preventDefault();
          submit();
        } else if (event.key === 'Escape') {
          setEditing(false);
        }
      }}
    >
      <div className="flex flex-wrap gap-2">
        <div className="grid gap-1">
          <Label htmlFor={`${id}-date`} className="t-small">
            Data
          </Label>
          <Input
            ref={dateRef}
            id={`${id}-date`}
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className="w-auto"
            autoFocus
          />
        </div>
        {withTime && (
          <div className="grid gap-1">
            <Label htmlFor={`${id}-time`} className="t-small">
              Horário (opcional)
            </Label>
            <Input
              ref={timeRef}
              id={`${id}-time`}
              type="time"
              value={time}
              disabled={!date}
              onChange={(event) => setTime(event.target.value)}
              className="w-auto"
            />
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs text-shu-text">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={saving} onClick={submit}>
          {saving ? 'Salvando…' : 'Salvar'}
        </Button>
        {value && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={saving}
            onClick={() => void save(null)}
          >
            Remover data
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={saving}
          onClick={() => setEditing(false)}
        >
          Cancelar
        </Button>
      </div>
    </div>
  );
}
