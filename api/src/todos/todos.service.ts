import { Injectable } from '@nestjs/common';
import { TodoNotFoundError } from '../common/errors.js';
import { PrismaClient } from '../generated/prisma/client.js';

const TODO_SELECT = { id: true, title: true, done: true, createdAt: true } as const;

// RF11. Every query filters by userId: another user's todo answers 404.
// Hidden todos ("Limpar concluídas") stay in the table but are never listed,
// and PATCH/DELETE treat them as missing (404), so a stale tab can't revive or
// delete one.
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
    const { count } = await this.prisma.todo.updateMany({
      where: { id, userId, hiddenAt: null },
      data: { done },
    });
    if (count === 0) throw new TodoNotFoundError(`todo ${id} not found`);
    const todo = await this.prisma.todo.findFirst({
      where: { id, userId, hiddenAt: null },
      select: TODO_SELECT,
    });
    // Removed or hidden between the two queries.
    if (!todo) throw new TodoNotFoundError(`todo ${id} not found`);
    return todo;
  }

  async remove(userId: string, id: number) {
    const { count } = await this.prisma.todo.deleteMany({ where: { id, userId, hiddenAt: null } });
    if (count === 0) throw new TodoNotFoundError(`todo ${id} not found`);
  }

  async hideDone(userId: string) {
    await this.prisma.todo.updateMany({
      where: { userId, done: true, hiddenAt: null },
      data: { hiddenAt: new Date() },
    });
  }
}
