import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { env } from './common/env.js';

async function bootstrap() {
  // Better Auth needs the raw body; the auth module re-adds parsers for other routes.
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.enableShutdownHooks();
  await app.listen(env.PORT);
}
await bootstrap();
