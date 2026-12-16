import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { env } from '../common/env.js';
import { McpKeyNotFoundError } from '../common/errors.js';
import { PrismaClient } from '../generated/prisma/client.js';

const KEY_PREFIX = 'shiori_';
// shiori_ + 43 base64url characters; anything much longer is not a key.
const MAX_KEY_LENGTH = 100;

const KEY_SELECT = {
  id: true,
  name: true,
  last4: true,
  lastUsedAt: true,
  createdAt: true,
} as const;

// The identity the MCP tools act as: everything they read or write is userId's.
export type McpKeyIdentity = { id: number; userId: string; name: string };

// RF17. Keys are random, shown once and looked up by their SHA-256; the key
// itself is never stored or logged. 32 random bytes make guessing hopeless, so
// a plain lookup by hash needs no constant-time compare or rate limit.
@Injectable()
export class McpKeysService {
  constructor(private readonly prisma: PrismaClient) {}

  // The URL the user pastes into the MCP client (through the BFF).
  serverUrl() {
    return `${env.PUBLIC_WEB_URL.replace(/\/+$/, '')}/api/mcp`;
  }

  list(userId: string) {
    return this.prisma.mcpKey.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: KEY_SELECT,
    });
  }

  // Returns the secret: the only time it leaves the server.
  async create(userId: string, name: string) {
    const secret = KEY_PREFIX + randomBytes(32).toString('base64url');
    const key = await this.prisma.mcpKey.create({
      data: { userId, name, keyHash: hashKey(secret), last4: secret.slice(-4) },
      select: KEY_SELECT,
    });
    return { key, secret };
  }

  // Revoking deletes the row, so the key stops working at once.
  async remove(userId: string, id: number) {
    const { count } = await this.prisma.mcpKey.deleteMany({ where: { id, userId } });
    if (count === 0) throw new McpKeyNotFoundError(`mcp key ${id} not found`);
  }

  // The key's identity, or null when it doesn't exist. Records the use.
  async authenticate(secret: string): Promise<McpKeyIdentity | null> {
    if (!secret.startsWith(KEY_PREFIX) || secret.length > MAX_KEY_LENGTH) return null;
    const key = await this.prisma.mcpKey.findUnique({
      where: { keyHash: hashKey(secret) },
      select: { id: true, userId: true, name: true },
    });
    if (!key) return null;
    // updateMany: a key revoked in between just updates nothing.
    await this.prisma.mcpKey.updateMany({
      where: { id: key.id },
      data: { lastUsedAt: new Date() },
    });
    return key;
  }
}

function hashKey(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}
