import { Request, Response, NextFunction } from 'express';

interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  message: string;
}

interface BucketEntry {
  count: number;
  resetAt: number;
}

/**
 * Lightweight in-memory IP rate limiter for single-instance Express deployments.
 * Multi-instance deployments should back rate limiting with a shared store (e.g. Redis).
 */
export function createIpRateLimiter(options: RateLimitOptions) {
  const buckets = new Map<string, BucketEntry>();

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of buckets.entries()) {
      if (entry.resetAt <= now) {
        buckets.delete(key);
      }
    }
  }, Math.min(options.windowMs, 5 * 60 * 1000));
  cleanup.unref();

  return function ipRateLimitMiddleware(req: Request, res: Response, next: NextFunction): void {
    const key = (req.ip || req.socket?.remoteAddress || 'unknown').trim();
    const now = Date.now();
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      return next();
    }

    if (existing.count >= options.maxRequests) {
      const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      res.status(429).json({
        error: options.message,
        retryAfterSeconds,
      });
      return;
    }

    existing.count += 1;
    next();
  };
}
