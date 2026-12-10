import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { abortOnError: false });
  try {
    const config = app.get(ConfigService);
    app.enableShutdownHooks();
    app.setGlobalPrefix('api');

    if (config.get<boolean>('API_DOCS_ENABLED')) {
      const options = new DocumentBuilder()
        .setTitle('Sellio API')
        .setDescription('Sellio REST API foundation')
        .setVersion('0.0.0')
        .addBearerAuth()
        .build();
      SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, options));
    }

    await app.listen(config.getOrThrow<number>('PORT'));
  } catch {
    await app.close().catch(() => undefined);
    throw new Error('API startup failed. Database identity and verified runtime connectivity are required.');
  }
}

bootstrap().catch(() => {
  Logger.error('API startup failed. Check the runtime configuration and database verification.', 'Bootstrap');
  process.exitCode = 1;
});
