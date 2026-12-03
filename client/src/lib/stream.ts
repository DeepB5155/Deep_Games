import { StreamVideoClient, type Call } from '@stream-io/video-react-sdk';
import { getServerBaseUrl } from './config';

export interface StreamTokenInfo {
  mode: 'stream' | 'mock';
  apiKey: string | null;
  token: string | null;
  userId: string;
  callId: string;
}

export async function fetchStreamToken(userId: string, roomCode: string): Promise<StreamTokenInfo> {
  const baseUrl = getServerBaseUrl();
  const res = await fetch(`${baseUrl}/api/stream-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, roomCode }),
  });
  if (!res.ok) {
    throw new Error(`Token request failed (${res.status})`);
  }
  return (await res.json()) as StreamTokenInfo;
}

export async function connectStreamCall(
  info: StreamTokenInfo,
  displayName: string
): Promise<{ client: StreamVideoClient; call: Call }> {
  if (info.mode !== 'stream' || !info.apiKey || !info.token) {
    throw new Error('Stream keys are not configured');
  }

  const client = StreamVideoClient.getOrCreateInstance({
    apiKey: info.apiKey,
    user: { id: info.userId, name: displayName },
    token: info.token,
  });

  const call = client.call('default', info.callId);
  await call.join({ create: true });

  // Prefer front camera and balanced 4:3 resolution so mobile & laptop feeds frame well
  await Promise.allSettled([
    call.camera.selectTargetResolution({ width: 640, height: 480 }),
    call.camera.selectDirection('front'),
  ]);

  // Attempt to enable mic & camera immediately (don't fail call join if device has no cam/mic)
  await Promise.allSettled([call.camera.enable(), call.microphone.enable()]);

  return { client, call };
}
