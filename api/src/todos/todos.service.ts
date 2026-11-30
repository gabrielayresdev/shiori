import { Injectable } from '@nestjs/common';
import { TodoNotFoundError } from '../common/errors.js';
import { PrismaClient } from '../generated/prisma/client.js';

const TODO_SELECT = { id: true, title: true, done: true, createdAt: true } as const;

// RF11. Every query filters by userId: another user's todo answers 404.
@Injectable()
export class TodosService {
  constructor(private readonly prisma: PrismaClient) {}

  // Pending first, then done, each group in creation order. The web app
  // repeats this order in sortTodos (web/lib/todos.ts).
  list(userId: string) {
    return this.prisma.todo.findMany({
      where: { userId },
      orderBy: [{ done: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      select: TODO_SELECT,
    });
  }

  create(userId: string, title: string) {
    return this.prisma.todo.create({ data: { userId, title }, select: TODO_SELECT });
  }

  async setDone(userId: string, id: number, done: boolean) {
    const { count } = await this.prisma.todo.updateMany({ where: { id, userId }, data: { done } });
    if (count === 0) throw new TodoNotFoundError(`todo ${id} not found`);
    const todo = await this.prisma.todo.findFirst({ where: { id, userId }, select: TODO_SELECT });
    // Removed between the two queries.
    if (!todo) throw new TodoNotFoundError(`todo ${id} not found`);
    return todo;
  }

  async remove(userId: string, id: number) {
    const { count } = await this.prisma.todo.deleteMany({ where: { id, userId } });
    if (count === 0) throw new TodoNotFoundError(`todo ${id} not found`);
  }

  async clearDone(userId: string) {
    await this.prisma.todo.deleteMany({ where: { userId, done: true } });
  }
}
