import { HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import { RateLimitMiddleware } from './rate-limit.middleware';

describe('RateLimitMiddleware', () => {
  it('enforces independent rate limits per client req.ip', () => {
    const configService = {
      get: jest.fn((key: string) =>
        key === 'app.httpRateLimitMax' ? 2 : key === 'app.httpRateLimitTtlMs' ? 60000 : undefined,
      ),
    } as unknown as ConfigService;

    const middleware = new RateLimitMiddleware(configService);
    const next = jest.fn();
    const res = { setHeader: jest.fn() } as unknown as Response;

    const reqUserA = { ip: '203.0.113.10', socket: { remoteAddress: '127.0.0.1' } } as unknown as Request;
    const reqUserB = { ip: '198.51.100.42', socket: { remoteAddress: '127.0.0.1' } } as unknown as Request;

    middleware.use(reqUserA, res, next);
    middleware.use(reqUserA, res, next);
    expect(() => middleware.use(reqUserA, res, next)).toThrow(HttpException);

    // User B still has full independent quota
    expect(() => middleware.use(reqUserB, res, next)).not.toThrow();
    expect(next).toHaveBeenCalledTimes(3);
  });
});
