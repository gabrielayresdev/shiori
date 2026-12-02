// RF11: the todo list on the home page.

// An item of GET /api/todos. createdAt is an ISO timestamp.
export type Todo = { id: number; title: string; done: boolean; createdAt: string };

// Same limit as the API (todos/todos.schema.ts).
export const TODO_TITLE_MAX = 200;

// The API's order: pending first, then done, each group by creation (id breaks
// ties). Reapplied after every local change.
export function sortTodos(todos: Todo[]): Todo[] {
  return [...todos].sort(
    (a, b) =>
      Number(a.done) - Number(b.done) ||
      Date.parse(a.createdAt) - Date.parse(b.createdAt) ||
      a.id - b.id,
  );
}
