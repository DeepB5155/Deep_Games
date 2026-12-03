import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@ludo/shared';
import { RoomManager } from './roomManager.js';
import { createCorsOriginHandler, createRateLimiter, parseAllowedOrigins } from './security.js';
import { createStreamTokenForUser } from './streamToken.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config();

const PORT = Number(process.env.PORT ?? 3001);
const isProduction = process.env.NODE_ENV === 'production';
const allowedOrigins = parseAllowedOrigins(process.env.CLIENT_ORIGIN, isProduction);

if (isProduction && Array.isArray(allowedOrigins) && allowedOrigins.length === 0) {
  console.warn(
    '[security] NODE_ENV=production with no valid CLIENT_ORIGIN set — cross-origin requests will be blocked!'
  );
}

const corsOriginHandler = createCorsOriginHandler(allowedOrigins);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(
  cors({
    origin: corsOriginHandler,
    credentials: true,
    methods: ['GET', 'POST', 'OPTIONS'],
  })
);
app.use(express.json({ limit: '16kb' }));

const server = http.createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(server, {
  cors: {
    origin: corsOriginHandler,
    credentials: true,
    methods: ['GET', 'POST'],
  },
  maxHttpBufferSize: 32_768,
});

const roomManager = new RoomManager(io);
io.on('connection', (socket) => {
  roomManager.registerSocket(socket);
});

const checkTokenRateLimit = createRateLimiter({ windowMs: 60_000, maxRequests: 25 });

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'ludo-server', timestamp: Date.now() });
});

app.post('/api/stream-token', (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkTokenRateLimit(clientIp)) {
    res.status(429).json({ error: 'Too many token requests. Please wait a moment.' });
    return;
  }

  const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
  const roomCode = typeof req.body?.roomCode === 'string' ? req.body.roomCode.trim().toUpperCase() : '';

  if (!userId || !roomCode) {
    res.status(400).json({ error: 'userId and roomCode are required' });
    return;
  }

  // Only allow active human players in the room to mint a Stream call token
  if (!roomManager.hasPlayerSession(roomCode, userId)) {
    res.status(403).json({ error: 'Join the room before requesting a video token' });
    return;
  }

  // Stream user IDs allow letters, digits, @, _, -
  const safeUserId = userId.replace(/[^a-zA-Z0-9_@-]/g, '_').slice(0, 64);
  const data = createStreamTokenForUser(safeUserId, roomCode);
  res.json(data);
});

server.listen(PORT, () => {
  const hasStream = Boolean(process.env.STREAM_API_KEY && process.env.STREAM_API_SECRET);
  const corsMode = allowedOrigins === '*' ? 'dev-wildcard' : `${allowedOrigins.length} origin(s)`;
  console.log(
    `[ludo-server] listening on port ${PORT} (stream=${hasStream ? 'enabled' : 'mock-fallback'}, cors=${corsMode})`
  );
});
