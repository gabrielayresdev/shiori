import { z } from 'zod';
import { RouteIdSchema } from '../common/route-id.js';
import { text } from '../common/text.js';

// POST /todos. The title can't be edited later (RF11).
export const CreateTodoSchema = z.object({
  title: text(1, 200),
});

export type CreateTodo = z.infer<typeof CreateTodoSchema>;

// PATCH /todos/:id. Strict: only `done`, the client sends the wanted value
// (not "toggle"), so quick repeated clicks settle on the last one.
export const UpdateTodoSchema = z.strictObject({
  done: z.boolean(),
});

export type UpdateTodo = z.infer<typeof UpdateTodoSchema>;

export const TodoIdSchema = RouteIdSchema;

// DELETE /todos?done=1. Required, so a bare DELETE /todos never removes anything.
export const ClearTodosQuerySchema = z.object({
  done: z.literal('1'),
});
