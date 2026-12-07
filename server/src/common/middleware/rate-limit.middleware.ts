import { Injectable, NestMiddleware, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NextFunction, Request, Response } from 'express';

interface RateWindow {
  count: number;
  resetAt: number;
}

@Injectable()
export class RateLimitMiddleware implements NestMiddleware {
  private readonly windows = new Map<string, RateWindow>();
  private readonly ttlMs: number;
  private readonly maxReq: number;

  constructor(private readonly configService: ConfigService) {
    this.ttlMs = this.configService.get<number>('app.httpRateLimitTtlMs') ?? 60000;
    this.maxReq = this.configService.get<number>('app.httpRateLimitMax') ?? 120;
  }

  use(req: Request, res: Response, next: NextFunction): void {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    let entry = this.windows.get(ip);

    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + this.ttlMs };
      this.windows.set(ip, entry);
    }

    entry.count += 1;
    res.setHeader('X-RateLimit-Limit', String(this.maxReq));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, this.maxReq - entry.count)));

    if (entry.count > this.maxReq) {
      throw new HttpException('Too many requests. Please slow down.', HttpStatus.TOO_MANY_REQUESTS);
    }

    // Periodically prune expired windows so memory stays bounded
    if (this.windows.size > 2000) {
      for (const [key, val] of this.windows) {
        if (now > val.resetAt) this.windows.delete(key);
      }
    }

    next();
  }
}
