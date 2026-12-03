import { afterEach, describe, expect, it } from 'vitest';
import { createStreamTokenForUser, endStreamCall } from '../src/streamToken.js';

describe('Stream Token Helper', () => {
  afterEach(() => {
    delete process.env.STREAM_API_KEY;
    delete process.env.STREAM_API_SECRET;
  });

  it('returns mock fallback when STREAM_API_KEY and STREAM_API_SECRET are unset', () => {
    delete process.env.STREAM_API_KEY;
    delete process.env.STREAM_API_SECRET;

    const res = createStreamTokenForUser('player-1', 'ABC123');
    expect(res.mode).toBe('mock');
    expect(res.apiKey).toBeNull();
    expect(res.token).toBeNull();
    expect(res.callId).toBe('ludo-abc123');
    expect(res.userId).toBe('player-1');
  });

  it('issues a signed JWT when Stream key and secret are configured', () => {
    process.env.STREAM_API_KEY = 'test-key-123';
    process.env.STREAM_API_SECRET = 'test-secret-456789012345678901234567890';

    const res = createStreamTokenForUser('player-2', 'XYZ789');
    expect(res.mode).toBe('stream');
    expect(res.apiKey).toBe('test-key-123');
    expect(typeof res.token).toBe('string');
    expect(res.token!.split('.')).toHaveLength(3);
    expect(res.callId).toBe('ludo-xyz789');
  });

  it('endStreamCall safely resolves in mock mode when keys are unset', async () => {
    delete process.env.STREAM_API_KEY;
    delete process.env.STREAM_API_SECRET;
    await expect(endStreamCall('ABC123')).resolves.toBeUndefined();
  });
});
