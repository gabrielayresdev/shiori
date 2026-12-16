import { z } from 'zod';

// Shapes returned by the API's /settings/mcp-keys routes (RF17).
export type McpKey = {
  id: number;
  name: string;
  last4: string;
  lastUsedAt: string | null;
  createdAt: string;
};

export type McpKeysResponse = { serverUrl: string; keys: McpKey[] };

// POST /settings/mcp-keys 201: `secret` is the only time the key is shown.
export type CreatedMcpKey = { key: McpKey; secret: string };

// Mirrors CreateMcpKeySchema in api/src/mcp/mcp.schema.ts.
export const McpKeyFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Dê um nome à chave.')
    .max(100, 'O nome pode ter no máximo 100 caracteres.'),
});

export type McpKeyForm = z.infer<typeof McpKeyFormSchema>;
