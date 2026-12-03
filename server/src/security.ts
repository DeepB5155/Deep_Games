export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
}

export function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '');
}

/**
 * Resolves allowed CORS origins from CLIENT_ORIGIN.
 * In production, explicit origins are enforced and wildcards ('*') are disallowed.
 */
export function parseAllowedOrigins(
  rawOrigin: string | undefined,
  isProduction: boolean
): string[] | '*' {
  const cleaned = rawOrigin?.trim() ?? '';
  if (!cleaned || cleaned === '*') {
    return isProduction ? [] : '*';
  }

  const list = cleaned
    .split(',')
    .map(normalizeOrigin)
    .filter((origin) => Boolean(origin) && origin !== '*');

  if (list.length === 0) {
    return isProduction ? [] : '*';
  }
  return list;
}

/**
 * Creates a CORS origin verifier compatible with both Express cors and Socket.IO.
 */
export function createCorsOriginHandler(allowedOrigins: string[] | '*') {
  return (
    requestOrigin: string | undefined,
    callback: (err: Error | null, allow?: boolean) => void
  ) => {
    if (allowedOrigins === '*') {
      callback(null, true);
      return;
    }
    // Non-browser requests (e.g. Render health checks, curl) omit Origin header
    if (!requestOrigin) {
      callback(null, true);
      return;
    }
    const normalized = normalizeOrigin(requestOrigin);
    if (allowedOrigins.includes(normalized)) {
      callback(null, true);
      return;
    }
    callback(new Error('Origin not allowed by CORS'));
  };
}

/**
 * Simple bounded fixed-window per-key rate limiter (safe for single-instance Node servers).
 */
export function createRateLimiter({ windowMs, maxRequests }: RateLimiterOptions) {
  const buckets = new Map<string, { count: number; resetAt: number }>();

  return function isAllowed(key: string, now = Date.now()): boolean {
    if (buckets.size > 2000) {
      for (const [k, b] of buckets) {
        if (b.resetAt <= now) buckets.delete(k);
      }
    }

    const entry = buckets.get(key);
    if (!entry || entry.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }

    if (entry.count >= maxRequests) {
      return false;
    }

    entry.count += 1;
    return true;
  };
}
