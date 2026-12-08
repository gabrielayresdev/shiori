import { Injectable } from '@nestjs/common';
import { TodoNotFoundError } from '../common/errors.js';
import { PrismaClient } from '../generated/prisma/client.js';

const TODO_SELECT = { id: true, title: true, done: true, createdAt: true } as const;

// RF11. Every query filters by userId: another user's todo answers 404.
// Hidden todos ("Limpar concluídas") stay in the table but are never listed,
// and PATCH/DELETE treat them as missing (404), so a stale tab can't revive or
// delete one.
// RF16: done_at is set when a todo is marked done and cleared when unmarked;
// the activity chart counts it. Removing a done todo hides it instead, so
// tidying the list never erases activity.
@Injectable()
export class TodosService {
  constructor(private readonly prisma: PrismaClient) {}

  // Pending first, then done, each group in creation order. The web app
  // repeats this order in sortTodos (web/lib/todos.ts).
  list(userId: string) {
    return this.prisma.todo.findMany({
      where: { userId, hiddenAt: null },
      orderBy: [{ done: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      select: TODO_SELECT,
    });
  }

  create(userId: string, title: string) {
    return this.prisma.todo.create({ data: { userId, title }, select: TODO_SELECT });
  }

  async setDone(userId: string, id: number, done: boolean) {
    // Marking an already done todo again keeps its done_at (only pending rows
    // match), so a repeated click doesn't move the activity to another day.
    await this.prisma.todo.updateMany({
      where: { id, userId, hiddenAt: null, ...(done && { done: false }) },
      data: { done, doneAt: done ? new Date() : null },
    });
    const todo = await this.prisma.todo.findFirst({
      where: { id, userId, hiddenAt: null },
      select: TODO_SELECT,
    });
    // Missing, or removed or hidden between the two queries.
    if (!todo) throw new TodoNotFoundError(`todo ${id} not found`);
    return todo;
  }

  async remove(userId: string, id: number) {
    const hideIfDone = () =>
      this.prisma.todo.updateMany({
        where: { id, userId, hiddenAt: null, done: true },
        data: { hiddenAt: new Date() },
      });
    if ((await hideIfDone()).count > 0) return;
    // Only a pending todo is deleted, so a done one is never lost to a race.
    const { count } = await this.prisma.todo.deleteMany({
      where: { id, userId, hiddenAt: null, done: false },
    });
    if (count > 0) return;
    // Marked done between the two statements: hide it after all.
    if ((await hideIfDone()).count > 0) return;
    throw new TodoNotFoundError(`todo ${id} not found`);
  }

  async hideDone(userId: string) {
    await this.prisma.todo.updateMany({
      where: { userId, done: true, hiddenAt: null },
      data: { hiddenAt: new Date() },
    });
  }
}
