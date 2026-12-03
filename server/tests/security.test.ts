import { describe, expect, it } from 'vitest';
import {
  createCorsOriginHandler,
  createRateLimiter,
  parseAllowedOrigins,
} from '../src/security.js';

describe('Server Production Security Helpers', () => {
  it('blocks wildcard or empty CLIENT_ORIGIN in production while allowing dev wildcard locally', () => {
    expect(parseAllowedOrigins(undefined, true)).toEqual([]);
    expect(parseAllowedOrigins('*', true)).toEqual([]);
    expect(parseAllowedOrigins('*', false)).toBe('*');

    const origins = parseAllowedOrigins(' https://playludo.netlify.app/ , https://preview.netlify.app ', true);
    expect(origins).toEqual(['https://playludo.netlify.app', 'https://preview.netlify.app']);
  });

  it('validates incoming browser Origin headers strictly against allowed list', () => {
    const checker = createCorsOriginHandler(['https://playludo.netlify.app']);

    let allowedResult: { err: Error | null; allow?: boolean } = { err: null };
    checker('https://playludo.netlify.app', (err, allow) => {
      allowedResult = { err, allow };
    });
    expect(allowedResult).toEqual({ err: null, allow: true });

    let blockedErr: Error | null = null;
    checker('https://evil.example.com', (err) => {
      blockedErr = err;
    });
    expect(blockedErr?.message).toMatch(/CORS/i);

    // Non-browser health checks with no Origin are allowed
    let noOriginAllowed: boolean | undefined;
    checker(undefined, (_err, allow) => {
      noOriginAllowed = allow;
    });
    expect(noOriginAllowed).toBe(true);
  });

  it('rate limits repeated requests per IP within a window and resets after expiry', () => {
    const isAllowed = createRateLimiter({ windowMs: 1000, maxRequests: 2 });
    expect(isAllowed('1.2.3.4', 100)).toBe(true);
    expect(isAllowed('1.2.3.4', 200)).toBe(true);
    expect(isAllowed('1.2.3.4', 300)).toBe(false);
    // Different IP still allowed
    expect(isAllowed('5.6.7.8', 300)).toBe(true);
    // Window resets after windowMs
    expect(isAllowed('1.2.3.4', 1101)).toBe(true);
  });
});
