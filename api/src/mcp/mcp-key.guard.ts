import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { InvalidMcpKeyError } from '../common/errors.js';
import { type McpKeyIdentity, McpKeysService } from './mcp-keys.service.js';

export type McpRequest = Request & { mcpKey: McpKeyIdentity };

// RF17: /mcp is outside the session guard; this is its authentication.
// `Authorization: Bearer <key>`; anything else answers 401.
@Injectable()
export class McpKeyGuard implements CanActivate {
  constructor(private readonly keys: McpKeysService) {}

  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<McpRequest>();
    const secret = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '')?.[1];
    const key = secret ? await this.keys.authenticate(secret) : null;
    if (!key) throw new InvalidMcpKeyError('missing or unknown mcp key');
    req.mcpKey = key;
    return true;
  }
}
