import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';
import { ApplicationsService } from '../applications/applications.service.js';
import { JobSourceResolver } from '../job-sources/job-source.resolver.js';
import { McpKeyGuard, type McpRequest } from './mcp-key.guard.js';
import { buildMcpServer } from './mcp-tools.js';

// RF17: MCP over Streamable HTTP, stateless and with JSON responses (no SSE,
// no session). Outside the session guard: POST is authenticated by the key.
// GET/DELETE answer 405 without asking for a key, because a 401 there would
// send the client looking for OAuth under /.well-known/*.
@AllowAnonymous()
@Controller('mcp')
export class McpController {
  constructor(
    private readonly applications: ApplicationsService,
    private readonly resolver: JobSourceResolver,
  ) {}

  @Post()
  @UseGuards(McpKeyGuard)
  async handle(@Req() req: McpRequest, @Res() res: Response, @Body() body: unknown) {
    const server = buildMcpServer(req.mcpKey, {
      applications: this.applications,
      resolver: this.resolver,
    });
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    res.on('close', () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    // The body was already parsed by the JSON parser; pass it on.
    await transport.handleRequest(req, res, body);
  }

  @Get()
  @HttpCode(405)
  @Header('Allow', 'POST')
  stream() {
    return { reason: 'method_not_allowed' };
  }

  @Delete()
  @HttpCode(405)
  @Header('Allow', 'POST')
  endSession() {
    return { reason: 'method_not_allowed' };
  }
}
