import { Module } from '@nestjs/common';
import { AuthModule as BetterAuthModule } from '@thallesp/nestjs-better-auth';
import { auth } from './auth.js';
import { MeController } from './me.controller.js';

// Registers the Better Auth handler on /auth/* and the global auth guard:
// every other route requires a session unless marked @AllowAnonymous().
@Module({
  // 512kb fits the 50k-character pasted job text even when it is all multi-byte.
  imports: [BetterAuthModule.forRoot({ auth, bodyParser: { json: { limit: '512kb' } } })],
  controllers: [MeController],
})
export class AuthModule {}
