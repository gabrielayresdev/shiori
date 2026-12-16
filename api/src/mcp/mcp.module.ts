import { Module } from '@nestjs/common';
import { ApplicationsModule } from '../applications/applications.module.js';
import { JobSourcesModule } from '../job-sources/job-sources.module.js';
import { McpController } from './mcp.controller.js';
import { McpKeyGuard } from './mcp-key.guard.js';
import { McpKeysController } from './mcp-keys.controller.js';
import { McpKeysService } from './mcp-keys.service.js';

// RF17: personal keys (/settings/mcp-keys) and the MCP server (/mcp).
@Module({
  imports: [ApplicationsModule, JobSourcesModule],
  controllers: [McpKeysController, McpController],
  providers: [McpKeysService, McpKeyGuard],
})
export class McpModule {}
