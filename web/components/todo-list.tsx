'use client';

import { X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type FormEvent, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { todoErrorMessage } from '@/lib/labels';
import { sortTodos, TODO_TITLE_MAX, type Todo } from '@/lib/todos';
import { cn } from '@/lib/utils';

type CallResult =
  | { ok: true; res: Response }
  | { ok: false; reason?: string; message: string }
  // 401: already on the way to /login.
  | { ok: false; redirected: true };

// RF11. Local state; only a toggle calls router.refresh(), because a done todo
// counts in the activity chart (RF16). Removing a done todo hides it on the
// server, so its activity stays and the chart needs no refresh. Toggle, remove
// and clear are optimistic and roll back on error; create waits for the real id.
export function TodoList({ initial }: { initial: Todo[] }) {
  const router = useRouter();
  const [todos, setTodos] = useState(initial);
  const [title, setTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // POST /hide-done hides what is done on the server, so it waits for every
  // toggle to land, and no toggle starts while it runs.
  const [pendingToggles, setPendingToggles] = useState(0);
  const [clearing, setClearing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  // Guards a second Enter before the disabled input re-renders.
  const creatingRef = useRef(false);
  // Latest toggle request per todo: only that one may roll back.
  const toggleSeq = useRef(new Map<number, number>());

  const doneCount = todos.filter((todo) => todo.done).length;
  const openCount = todos.length - doneCount;

  async function call(path: string, init: RequestInit): Promise<CallResult> {
    let res: Response;
    try {
      res = await fetch(`/api/todos${path}`, init);
    } catch {
      return { ok: false, message: todoErrorMessage({ code: 'UPSTREAM_UNAVAILABLE' }) };
    }
    if (res.status === 401) {
      router.push('/login');
      return { ok: false, redirected: true };
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { reason?: string; code?: string };
      return { ok: false, reason: body.reason, message: todoErrorMessage(body) };
    }
    return { ok: true, res };
  }

  // Puts todos back (rollback of a remove or clear), skipping any still listed.
  function restore(removed: Todo[]) {
    setTodos((current) => {
      const ids = new Set(current.map((todo) => todo.id));
      return sortTodos([...current, ...removed.filter((todo) => !ids.has(todo.id))]);
    });
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || creatingRef.current) return;
    creatingRef.current = true;
    setCreating(true);
    setError(null);
    const result = await call('', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: trimmed }),
    });
    creatingRef.current = false;
    setCreating(false);
    if (!result.ok) {
      if (!('redirected' in result)) setError(result.message);
      return;
    }
    const { todo } = (await result.res.json()) as { todo: Todo };
    setTodos((current) => sortTodos([...current, todo]));
    setTitle('');
    // The input was disabled while saving, which drops focus.
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  async function toggle(todo: Todo, done: boolean) {
    const seq = (toggleSeq.current.get(todo.id) ?? 0) + 1;
    toggleSeq.current.set(todo.id, seq);
    setError(null);
    setTodos((current) =>
      sortTodos(current.map((item) => (item.id === todo.id ? { ...item, done } : item))),
    );
    setPendingToggles((count) => count + 1);
    // The wanted value, not "toggle": the last click wins.
    const result = await call(`/${todo.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ done }),
    });
    setPendingToggles((count) => count - 1);
    if (result.ok) {
      // Only the latest click on this todo refreshes the chart.
      if (toggleSeq.current.get(todo.id) === seq) router.refresh();
      return;
    }
    if ('redirected' in result) return;
    if (result.reason === 'todo_not_found') {
      setError(result.message);
      setTodos((current) => current.filter((item) => item.id !== todo.id));
      return;
    }
    // A newer click on the same todo owns its state now: no rollback, no error.
    if (toggleSeq.current.get(todo.id) !== seq) return;
    setError(result.message);
    setTodos((current) =>
      sortTodos(current.map((item) => (item.id === todo.id ? { ...item, done: !done } : item))),
    );
  }

  async function remove(todo: Todo) {
    setError(null);
    setTodos((current) => current.filter((item) => item.id !== todo.id));
    const result = await call(`/${todo.id}`, { method: 'DELETE' });
    // Already gone on the server: the goal is met.
    if (result.ok || 'redirected' in result || result.reason === 'todo_not_found') return;
    setError(result.message);
    restore([todo]);
  }

  async function clearDone() {
    if (pendingToggles > 0 || clearing) return;
    setConfirming(false);
    setClearing(true);
    setError(null);
    const removed = todos.filter((todo) => todo.done);
    setTodos((current) => current.filter((todo) => !todo.done));
    // Hidden, not deleted: they stay in the database.
    const result = await call('/hide-done', { method: 'POST' });
    setClearing(false);
    if (result.ok || 'redirected' in result) return;
    setError(result.message);
    restore(removed);
  }

  return (
    <Card className="h-full">
      <CardHeader className="flex items-baseline justify-between gap-4">
        <CardTitle>Tarefas</CardTitle>
        <p className="t-small text-muted-foreground">
          {openCount === 1 ? '1 aberta' : `${openCount} abertas`}
        </p>
      </CardHeader>
      <CardContent className="grid gap-3">
        <form onSubmit={create} className="flex gap-2">
          <Input
            ref={inputRef}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Nova tarefa"
            aria-label="Nova tarefa"
            maxLength={TODO_TITLE_MAX}
            disabled={creating}
            autoComplete="off"
          />
          <Button type="submit" variant="outline" disabled={creating || !title.trim()}>
            Adicionar
          </Button>
        </form>
        {todos.length === 0 ? (
          <p className="text-muted-foreground">Nenhuma tarefa.</p>
        ) : (
          <ul className="-mx-1 max-h-80 overflow-y-auto px-1">
            {todos.map((todo) => (
              <li key={todo.id} className="flex items-center gap-2">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2">
                  <Checkbox
                    checked={todo.done}
                    disabled={clearing}
                    onCheckedChange={(checked) => toggle(todo, checked)}
                  />
                  <span
                    className={cn(
                      'min-w-0 leading-5 break-words',
                      todo.done && 'text-muted-foreground line-through',
                    )}
                  >
                    {todo.title}
                  </span>
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="text-muted-foreground"
                  aria-label="Remover tarefa"
                  onClick={() => remove(todo)}
                >
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {doneCount > 0 &&
          (confirming ? (
            <div className="flex flex-wrap items-center gap-2">
              <span>
                {doneCount === 1 ? 'Limpar 1 concluída?' : `Limpar ${doneCount} concluídas?`}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={pendingToggles > 0}
                onClick={clearDone}
              >
                Limpar
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setConfirming(false)}>
                Cancelar
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="justify-self-start"
              onClick={() => setConfirming(true)}
            >
              Limpar concluídas
            </Button>
          ))}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
