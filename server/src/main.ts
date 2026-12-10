import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { AppModule } from './app.module';
import { TwoSoulsWsAdapter } from './modules/websocket/two-souls-ws.adapter';

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.set('trust proxy', 1);

  const configService = app.get(ConfigService);
  const port = configService.get<number>('app.port') ?? 8080;
  const host = configService.get<string>('app.host') ?? '0.0.0.0';
  const corsOrigin = configService.get<string>('app.corsOrigin') ?? 'http://localhost:5173';
  const serveStatic = configService.get<boolean>('app.serveStatic') ?? true;
  const maxPayload = configService.get<number>('app.wsMaxMsgBytes') ?? 16384;

  app.enableCors({
    origin: corsOrigin.split(',').map((o) => o.trim()),
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  app.useWebSocketAdapter(new TwoSoulsWsAdapter(app, maxPayload));

  // Optionally serve the built React frontend (application/dist) in production
  if (serveStatic) {
    const candidates = [
      path.resolve(process.cwd(), '../application/dist'),
      path.resolve(process.cwd(), 'application/dist'),
      path.resolve(__dirname, '../../../../application/dist'),
    ];
    const staticDir = candidates.find((p) => fs.existsSync(path.join(p, 'index.html')));
    if (staticDir) {
      app.useStaticAssets(staticDir);
      const expressApp = app.getHttpAdapter().getInstance();
      expressApp.get(/^(?!\/api\/).*/, (_req: unknown, res: { sendFile: (f: string) => void }) => {
        res.sendFile(path.join(staticDir, 'index.html'));
      });
      logger.log(`Serving React frontend from ${staticDir}`);
    }
  }

  await app.listen(port, host);
  logger.log(`Two Souls NestJS server running on http://${host}:${port}`);

  if (host !== '127.0.0.1') {
    for (const list of Object.values(os.networkInterfaces())) {
      for (const addr of list || []) {
        if (addr.family === 'IPv4' && !addr.internal) {
          logger.log(`  same Wi-Fi / LAN:   http://${addr.address}:${port}`);
        }
      }
    }
  }
}

void bootstrap();
