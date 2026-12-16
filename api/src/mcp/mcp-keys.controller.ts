import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { type CreateMcpKey, CreateMcpKeySchema, McpKeyIdSchema } from './mcp.schema.js';
import { McpKeysService } from './mcp-keys.service.js';

// RF17: the user's MCP keys, managed from /settings (session required).
@Controller('settings/mcp-keys')
export class McpKeysController {
  constructor(private readonly keys: McpKeysService) {}

  @Get()
  async list(@Session() session: UserSession) {
    return { serverUrl: this.keys.serverUrl(), keys: await this.keys.list(session.user.id) };
  }

  @Post()
  create(
    @Session() session: UserSession,
    @Body(new ZodValidationPipe(CreateMcpKeySchema)) body: CreateMcpKey,
  ) {
    return this.keys.create(session.user.id, body.name);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(McpKeyIdSchema)) id: number,
  ) {
    await this.keys.remove(session.user.id, id);
  }
}
