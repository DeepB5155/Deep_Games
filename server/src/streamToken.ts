import { StreamClient } from '@stream-io/node-sdk';

export interface StreamTokenResponse {
  mode: 'stream' | 'mock';
  apiKey: string | null;
  token: string | null;
  userId: string;
  callId: string;
}

export function getStreamCallId(roomCode: string): string {
  return `ludo-${roomCode.trim().toLowerCase()}`;
}

export function createStreamTokenForUser(userId: string, roomCode: string): StreamTokenResponse {
  const apiKey = process.env.STREAM_API_KEY?.trim();
  const apiSecret = process.env.STREAM_API_SECRET?.trim();
  const callId = getStreamCallId(roomCode);

  if (!apiKey || !apiSecret) {
    return {
      mode: 'mock',
      apiKey: null,
      token: null,
      userId,
      callId,
    };
  }

  const client = new StreamClient(apiKey, apiSecret);
  // Token valid for 4 hours
  const validityInSeconds = 4 * 60 * 60;
  const token = client.generateUserToken({
    user_id: userId,
    validity_in_seconds: validityInSeconds,
  });

  return {
    mode: 'stream',
    apiKey,
    token,
    userId,
    callId,
  };
}

/**
 * Ends the active Stream Video call for a room so no idle participant-minutes are consumed.
 * Safe no-op in mock mode or if the call was never created / already ended.
 */
export async function endStreamCall(roomCode: string): Promise<void> {
  const apiKey = process.env.STREAM_API_KEY?.trim();
  const apiSecret = process.env.STREAM_API_SECRET?.trim();
  if (!apiKey || !apiSecret) return;

  try {
    const client = new StreamClient(apiKey, apiSecret);
    await client.video.call('default', getStreamCallId(roomCode)).end();
  } catch {
    // Ignore errors when call wasn't started yet or was already ended
  }
}
