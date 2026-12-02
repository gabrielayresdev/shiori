import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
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

  // "Limpar concluídas": hides the done todos, it doesn't delete them.
  @Post('hide-done')
  @HttpCode(204)
  async hideDone(@Session() session: UserSession) {
    await this.todos.hideDone(session.user.id);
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
