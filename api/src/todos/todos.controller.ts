import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  ClearTodosQuerySchema,
  type CreateTodo,
  CreateTodoSchema,
  TodoIdSchema,
  type UpdateTodo,
  UpdateTodoSchema,
} from './todos.schema.js';
import { TodosService } from './todos.service.js';

@Controller('todos')
export class TodosController {
  constructor(private readonly todos: TodosService) {}

  @Get()
  async list(@Session() session: UserSession) {
    return { todos: await this.todos.list(session.user.id) };
  }

  @Post()
  async create(
    @Session() session: UserSession,
    @Body(new ZodValidationPipe(CreateTodoSchema)) body: CreateTodo,
  ) {
    return { todo: await this.todos.create(session.user.id, body.title) };
  }

  @Patch(':id')
  async update(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(TodoIdSchema)) id: number,
    @Body(new ZodValidationPipe(UpdateTodoSchema)) body: UpdateTodo,
  ) {
    return { todo: await this.todos.setDone(session.user.id, id, body.done) };
  }

  // DELETE /todos?done=1. The pipe rejects any other query with 400, so a
  // bare DELETE /todos never removes anything; the value itself is unused.
  @Delete()
  @HttpCode(204)
  async clearDone(
    @Session() session: UserSession,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- validated, not read
    @Query(new ZodValidationPipe(ClearTodosQuerySchema)) _query: unknown,
  ) {
    await this.todos.clearDone(session.user.id);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(TodoIdSchema)) id: number,
  ) {
    await this.todos.remove(session.user.id, id);
  }
}
