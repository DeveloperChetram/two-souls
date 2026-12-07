import { registerAs } from '@nestjs/config';

export default registerAs('app', () => ({
  port: Number(process.env.PORT || 8080),
  host: process.env.HOST || '0.0.0.0',
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  serveStatic: process.env.SERVE_STATIC !== 'false',
  chatPersistenceDefault: process.env.CHAT_PERSISTENCE_DEFAULT !== 'false',
  wsMaxMsgBytes: Number(process.env.WS_MAX_MSG_BYTES || 16384),
  wsMaxMsgPerSec: Number(process.env.WS_MAX_MSG_PER_SEC || 60),
  wsIdleTimeoutMs: Number(process.env.WS_IDLE_TIMEOUT_MS || 120000),
  httpRateLimitTtlMs: Number(process.env.HTTP_RATE_LIMIT_TTL_MS || 60000),
  httpRateLimitMax: Number(process.env.HTTP_RATE_LIMIT_MAX || 120),
}));
