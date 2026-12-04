import crypto from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import {
  ALLOWED_TURN_DURATIONS,
  ClientToServerEvents,
  DEFAULT_TURN_DURATION_MS,
  GameState,
  GameType,
  MODE_COLORS,
  MoveResultPayload,
  PlayerColor,
  PlayerState,
  ServerToClientEvents,
  advanceTurnOnTimeout,
  applyDiceRoll,
  applyTokenMove,
  chooseBestBotMove,
  createInitialGameState,
  createInitialTokens,
  drawFromDiceShoe,
  drawFromIstoShoe,
  getValidTokenIds,
  selectIstoRoll,
  startGame,
} from '@ludo/shared';
import { rollFairCowries, rollFairDice } from './ludoEngine.js';
import { endStreamCall } from './streamToken.js';

type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents>;
type GameIO = Server<ClientToServerEvents, ServerToClientEvents>;

export const EMPTY_ROOM_GRACE_MS = 90_000;
export const POST_MATCH_CALL_END_MS = 2 * 60_000;
export const MAX_ACTIVE_ROOMS = 250;

interface RoomRecord {
  state: GameState;
  shoes: Map<PlayerColor, number[]>;
  turnTimer: ReturnType<typeof setTimeout> | null;
  botTimer: ReturnType<typeof setTimeout> | null;
  autoMoveTimer: ReturnType<typeof setTimeout> | null;
  cleanupTimer: ReturnType<typeof setTimeout> | null;
  postMatchTimer: ReturnType<typeof setTimeout> | null;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BOT_NAMES = ['LudoBot Alpha', 'DiceMaster Bot', 'TurboBot', 'LuckyBot'];

export class RoomManager {
  private rooms = new Map<string, RoomRecord>();
  private socketToRoom = new Map<string, { roomCode: string; playerId: string }>();

  constructor(
    private io: GameIO,
    private onCallEnd: (roomCode: string) => void = (roomCode) => {
      void endStreamCall(roomCode);
    }
  ) {}

  registerSocket(socket: GameSocket) {
    socket.on('create_room', (payload, cb) => {
      try {
        const name = sanitizeName(payload.name);
        if (!name) return cb({ ok: false, error: 'Please enter a valid display name.' });
        const sessionId = sanitizeSessionId(payload.sessionId);
        if (!sessionId) return cb({ ok: false, error: 'Invalid player session.' });

        this.leaveCurrentRoom(socket);

        if (this.rooms.size >= MAX_ACTIVE_ROOMS) {
          return cb({ ok: false, error: 'Server room capacity reached. Please try again shortly.' });
        }

        const roomCode = this.generateUniqueRoomCode();
        const gameType: GameType = sanitizeGameType(payload.gameType);
        const colors = MODE_COLORS[payload.mode];
        const playerId = crypto.randomUUID();
        const host: PlayerState = {
          id: playerId,
          sessionId,
          name,
          color: colors[0],
          isHost: true,
          isBot: false,
          isConnected: true,
          missedTurns: 0,
          finishedRank: null,
          hasCaptured: gameType === 'isto' ? false : undefined,
          tokens: createInitialTokens(colors[0], payload.variant, gameType),
        };

        const state = createInitialGameState(roomCode, payload.mode, payload.variant, [host], {
          gameType,
          diceMode: payload.diceMode,
          turnDurationMs: sanitizeTurnDuration(payload.turnDurationMs),
          botDifficulty: payload.botDifficulty,
          autoMoveSingle: payload.autoMoveSingle,
        });
        state.lastActionText = `${name} created ${gameType.toUpperCase()} room ${roomCode}.`;

        this.rooms.set(roomCode, {
          state,
          shoes: new Map(),
          turnTimer: null,
          botTimer: null,
          autoMoveTimer: null,
          cleanupTimer: null,
          postMatchTimer: null,
        });

        socket.join(roomCode);
        this.socketToRoom.set(socket.id, { roomCode, playerId });
        cb({ ok: true, roomCode, playerId, gameState: state });
      } catch (err) {
        cb({ ok: false, error: err instanceof Error ? err.message : 'Failed to create room' });
      }
    });

    socket.on('join_room', (payload, cb) => {
      try {
        const roomCode = payload.roomCode.trim().toUpperCase();
        const record = this.rooms.get(roomCode);
        if (!record) {
          return cb({ ok: false, error: `Room "${roomCode}" not found.` });
        }

        const { state } = record;
        if (record.cleanupTimer) {
          clearTimeout(record.cleanupTimer);
          record.cleanupTimer = null;
        }

        const sessionId = sanitizeSessionId(payload.sessionId);
        if (!sessionId) return cb({ ok: false, error: 'Invalid player session.' });

        // Check reconnection by sessionId
        const existing = state.players.find((p) => p.sessionId === sessionId);
        if (existing) {
          this.leaveCurrentRoom(socket);
          existing.isConnected = true;
          existing.isBot = false;
          existing.missedTurns = 0;
          const cleanName = sanitizeName(payload.name);
          if (cleanName) existing.name = cleanName;

          socket.join(roomCode);
          this.socketToRoom.set(socket.id, { roomCode, playerId: existing.id });
          state.lastActionText = `${existing.name} reconnected.`;
          this.io.to(roomCode).emit('room_updated', state);
          return cb({ ok: true, roomCode, playerId: existing.id, gameState: state });
        }

        const name = sanitizeName(payload.name);
        if (!name) return cb({ ok: false, error: 'Please enter a valid display name.' });

        if (state.phase !== 'lobby') {
          return cb({ ok: false, error: 'This match has already started.' });
        }

        const allowedColors = MODE_COLORS[state.mode];
        const takenColors = new Set(state.players.map((p) => p.color));
        const freeColor = allowedColors.find((c) => !takenColors.has(c));

        if (!freeColor) {
          return cb({ ok: false, error: `Room is full (${state.mode} max).` });
        }

        this.leaveCurrentRoom(socket);

        const playerId = crypto.randomUUID();
        const player: PlayerState = {
          id: playerId,
          sessionId,
          name,
          color: freeColor,
          isHost: false,
          isBot: false,
          isConnected: true,
          missedTurns: 0,
          finishedRank: null,
          hasCaptured: state.gameType === 'isto' ? false : undefined,
          tokens: createInitialTokens(freeColor, state.variant, state.gameType),
        };

        state.players.push(player);
        this.sortPlayersBySeat(state);
        state.lastActionText = `${name} joined as ${freeColor}.`;

        socket.join(roomCode);
        this.socketToRoom.set(socket.id, { roomCode, playerId });

        this.io.to(roomCode).emit('room_updated', state);
        cb({ ok: true, roomCode, playerId, gameState: state });
      } catch (err) {
        cb({ ok: false, error: err instanceof Error ? err.message : 'Failed to join room' });
      }
    });

    socket.on('update_settings', (payload) => {
      const ctx = this.getContext(socket);
      if (!ctx) return;
      const { record, player } = ctx;
      const { state } = record;
      if (!player.isHost || state.phase !== 'lobby') return;

      let resetTokens = false;

      if (payload.gameType) {
        const nextGameType = sanitizeGameType(payload.gameType);
        if (nextGameType !== state.gameType) {
          state.gameType = nextGameType;
          resetTokens = true;
        }
      }

      if (payload.mode && payload.mode !== state.mode) {
        state.mode = payload.mode;
        const allowed = MODE_COLORS[payload.mode];
        if (state.players.length > allowed.length) {
          state.players = [
            ...state.players.filter((p) => !p.isBot),
            ...state.players.filter((p) => p.isBot),
          ].slice(0, allowed.length);
        }
        state.players.forEach((p, idx) => {
          p.color = allowed[idx];
        });
        resetTokens = true;
      }

      if (payload.variant && payload.variant !== state.variant) {
        state.variant = payload.variant;
        resetTokens = true;
      }

      if (resetTokens) {
        state.players.forEach((p) => {
          p.hasCaptured = state.gameType === 'isto' ? false : undefined;
          p.tokens = createInitialTokens(p.color, state.variant, state.gameType);
        });
      }

      if (payload.diceMode) {
        state.diceMode = payload.diceMode;
      }

      if (typeof payload.turnDurationMs === 'number') {
        state.turnDurationMs = sanitizeTurnDuration(payload.turnDurationMs);
      }

      if (payload.botDifficulty) {
        state.botDifficulty = payload.botDifficulty;
      }

      if (typeof payload.autoMoveSingle === 'boolean') {
        state.autoMoveSingle = payload.autoMoveSingle;
      }

      const timerLabel = state.turnDurationMs === 0 ? 'Timer Off' : `${state.turnDurationMs / 1000}s`;
      state.lastActionText = `Settings: ${state.gameType.toUpperCase()} · ${state.mode} · ${state.variant} · ${
        state.diceMode === 'fair_shoe' ? 'Fair Shoe' : 'Random'
      } · ${timerLabel}`;
      this.io.to(state.roomCode).emit('room_updated', state);
    });

    socket.on('add_bot', () => {
      const ctx = this.getContext(socket);
      if (!ctx) return;
      const { record, player } = ctx;
      const { state } = record;
      if (!player.isHost || state.phase !== 'lobby') return;

      const allowed = MODE_COLORS[state.mode];
      const taken = new Set(state.players.map((p) => p.color));
      const freeColor = allowed.find((c) => !taken.has(c));
      if (!freeColor) {
        socket.emit('error_toast', { message: 'All seats are already filled.' });
        return;
      }

      const botIndex = state.players.filter((p) => p.isBot).length;
      const botName = BOT_NAMES[botIndex % BOT_NAMES.length];
      const bot: PlayerState = {
        id: `bot-${crypto.randomUUID()}`,
        sessionId: `bot-${crypto.randomUUID()}`,
        name: botName,
        color: freeColor,
        isHost: false,
        isBot: true,
        isConnected: true,
        missedTurns: 0,
        finishedRank: null,
        hasCaptured: state.gameType === 'isto' ? false : undefined,
        tokens: createInitialTokens(freeColor, state.variant, state.gameType),
      };

      state.players.push(bot);
      this.sortPlayersBySeat(state);
      state.lastActionText = `${botName} added to ${freeColor} seat.`;
      this.io.to(state.roomCode).emit('room_updated', state);
    });

    socket.on('remove_bot', ({ color }) => {
      const ctx = this.getContext(socket);
      if (!ctx) return;
      const { record, player } = ctx;
      const { state } = record;
      if (!player.isHost || state.phase !== 'lobby') return;

      const idx = state.players.findIndex((p) => p.color === color && p.isBot);
      if (idx === -1) return;

      const [removed] = state.players.splice(idx, 1);
      state.lastActionText = `${removed.name} removed.`;
      this.io.to(state.roomCode).emit('room_updated', state);
    });

    socket.on('select_color', ({ color }) => {
      const ctx = this.getContext(socket);
      if (!ctx) return;
      const { record, player } = ctx;
      const { state } = record;
      if (state.phase !== 'lobby') return;

      const allowed = MODE_COLORS[state.mode];
      if (!allowed.includes(color)) return;
      if (player.color === color) return;

      if (state.players.some((p) => p.color === color)) {
        socket.emit('error_toast', { message: 'That color seat is already taken.' });
        return;
      }

      player.color = color;
      player.tokens = createInitialTokens(color, state.variant, state.gameType);
      this.sortPlayersBySeat(state);
      state.lastActionText = `${player.name} chose ${color}.`;
      this.io.to(state.roomCode).emit('room_updated', state);
    });

    socket.on('start_game', () => {
      const ctx = this.getContext(socket);
      if (!ctx) return;
      const { record, player } = ctx;
      const { state } = record;
      if (!player.isHost || state.phase !== 'lobby') return;

      if (state.players.length < 2) {
        socket.emit('error_toast', { message: 'Need at least 2 players (or add a Bot) to start.' });
        return;
      }

      this.clearTimers(record);
      record.shoes.clear();
      startGame(state);
      this.io.to(state.roomCode).emit('game_started', state);
      this.scheduleTimers(record);
    });

    socket.on('play_again', () => {
      const ctx = this.getContext(socket);
      if (!ctx) return;
      const { record, player } = ctx;
      const { state } = record;
      if (!player.isHost || state.phase !== 'finished') return;

      this.clearTimers(record);
      this.clearLifecycleTimers(record);
      record.shoes.clear();
      startGame(state);
      this.io.to(state.roomCode).emit('game_started', state);
      this.scheduleTimers(record);
    });

    socket.on('roll_dice', () => {
      const ctx = this.getContext(socket);
      if (!ctx) return;
      const { record, player } = ctx;
      const { state } = record;

      if (state.phase !== 'playing' || state.currentTurnColor !== player.color) {
        return;
      }

      const canRoll =
        state.gameType === 'isto'
          ? (state.rollsLeft ?? (state.hasRolled ? 0 : 1)) > 0
          : !state.hasRolled;
      if (!canRoll) return;

      player.missedTurns = 0;
      const value = this.rollForPlayer(record, player);
      this.clearTimers(record);

      const rollPayload = applyDiceRoll(state, value);
      this.io.to(state.roomCode).emit('dice_rolled', rollPayload);

      const pendingCount = state.pendingRolls?.length ?? 1;
      const rollsRemaining = state.rollsLeft ?? 0;
      const canAutoMove =
        rollPayload.validTokenIds.length === 1 &&
        (state.gameType === 'snakes' ||
          (state.autoMoveSingle &&
            (state.gameType !== 'isto' || (rollsRemaining === 0 && pendingCount === 1))));

      if (canAutoMove) {
        const onlyTokenId = rollPayload.validTokenIds[0];
        const onlyRollIndex = state.selectedRollIndex ?? undefined;
        record.autoMoveTimer = setTimeout(
          () => {
            if (
              state.phase !== 'playing' ||
              state.currentTurnColor !== player.color ||
              !state.hasRolled ||
              !state.validTokenIds.includes(onlyTokenId)
            ) {
              return;
            }
            this.clearTimers(record);
            const movePayload = applyTokenMove(state, onlyTokenId, Date.now(), onlyRollIndex);
            this.emitMoveResult(record, movePayload);
          },
          state.gameType === 'snakes' ? 750 : 950
        );
      }

      this.scheduleTimers(record);
    });

    socket.on('select_roll', ({ index }) => {
      const ctx = this.getContext(socket);
      if (!ctx) return;
      const { record, player } = ctx;
      const { state } = record;
      if (state.phase !== 'playing' || state.currentTurnColor !== player.color) return;
      if (selectIstoRoll(state, index)) {
        this.io.to(state.roomCode).emit('room_updated', state);
      }
    });

    socket.on('move_token', ({ tokenId, rollIndex }) => {
      const ctx = this.getContext(socket);
      if (!ctx) return;
      const { record, player } = ctx;
      const { state } = record;

      if (state.phase !== 'playing' || state.currentTurnColor !== player.color) {
        return;
      }

      if (state.gameType === 'isto') {
        const pending = state.pendingRolls ?? [];
        const chosenIdx = rollIndex ?? state.selectedRollIndex ?? 0;
        if (chosenIdx < 0 || chosenIdx >= pending.length) return;
        const valid = getValidTokenIds(player, pending[chosenIdx], 'isto');
        if (!valid.includes(tokenId)) return;

        player.missedTurns = 0;
        this.clearTimers(record);
        const movePayload = applyTokenMove(state, tokenId, Date.now(), chosenIdx);
        this.emitMoveResult(record, movePayload);
        return;
      }

      if (!state.hasRolled || !state.validTokenIds.includes(tokenId)) {
        return;
      }

      player.missedTurns = 0;
      this.clearTimers(record);

      const movePayload = applyTokenMove(state, tokenId);
      this.emitMoveResult(record, movePayload);
    });

    socket.on('send_chat', ({ text }) => {
      const ctx = this.getContext(socket);
      if (!ctx) return;
      const { record, player } = ctx;
      const clean = text.trim().slice(0, 240);
      if (!clean) return;

      this.io.to(record.state.roomCode).emit('chat_message', {
        id: crypto.randomUUID(),
        senderId: player.id,
        senderName: player.name,
        senderColor: player.color,
        text: clean,
        timestamp: Date.now(),
      });
    });

    socket.on('send_reaction', ({ emoji, targetColor }) => {
      const ctx = this.getContext(socket);
      if (!ctx) return;
      const { record, player } = ctx;
      const clean = emoji.trim().slice(0, 8);
      if (!clean) return;

      const validTarget =
        targetColor && record.state.players.some((p) => p.color === targetColor)
          ? targetColor
          : undefined;

      this.io.to(record.state.roomCode).emit('reaction', {
        id: crypto.randomUUID(),
        senderId: player.id,
        senderColor: player.color,
        targetColor: validTarget,
        emoji: clean,
        timestamp: Date.now(),
      });
    });

    socket.on('reclaim_control', () => {
      const ctx = this.getContext(socket);
      if (!ctx) return;
      const { record, player } = ctx;
      const { state } = record;
      if (state.phase !== 'playing' || !player.isBot) return;

      player.isBot = false;
      player.missedTurns = 0;
      player.isConnected = true;

      if (state.currentTurnColor === player.color) {
        this.clearTimers(record);
        state.turnDeadline =
          state.turnDurationMs > 0 ? Date.now() + state.turnDurationMs : null;
        this.scheduleTimers(record);
      }

      state.lastActionText = `${player.name} took control back from Bot!`;
      this.io.to(state.roomCode).emit('room_updated', state);
    });

    socket.on('leave_room', () => {
      this.leaveCurrentRoom(socket);
    });

    socket.on('disconnect', () => {
      this.handleDisconnect(socket);
    });
  }

  private rollForPlayer(record: RoomRecord, player: PlayerState): number {
    const isIsto = record.state.gameType === 'isto';
    if (record.state.diceMode === 'fair_shoe') {
      let shoe = record.shoes.get(player.color);
      if (!shoe) {
        shoe = [];
        record.shoes.set(player.color, shoe);
      }
      return isIsto
        ? drawFromIstoShoe(shoe, record.state.consecutiveSixes)
        : drawFromDiceShoe(shoe, record.state.consecutiveSixes);
    }
    return isIsto ? rollFairCowries() : rollFairDice();
  }

  private getContext(socket: GameSocket): { record: RoomRecord; player: PlayerState } | null {
    const ref = this.socketToRoom.get(socket.id);
    if (!ref) return null;
    const record = this.rooms.get(ref.roomCode);
    if (!record) return null;
    const player = record.state.players.find((p) => p.id === ref.playerId);
    if (!player) return null;
    return { record, player };
  }

  private leaveCurrentRoom(socket: GameSocket) {
    const ref = this.socketToRoom.get(socket.id);
    if (!ref) return;
    this.socketToRoom.delete(socket.id);
    socket.leave(ref.roomCode);

    const record = this.rooms.get(ref.roomCode);
    if (!record) return;
    const { state } = record;
    const idx = state.players.findIndex((p) => p.id === ref.playerId);
    if (idx === -1) return;

    const [leaving] = state.players.splice(idx, 1);
    if (leaving.isHost) {
      const nextHuman = state.players.find((p) => !p.isBot);
      if (nextHuman) nextHuman.isHost = true;
    }

    const anyHumanLeft = state.players.some((p) => !p.isBot && p.isConnected);
    if (!anyHumanLeft) {
      this.purgeRoom(record);
      return;
    }

    state.lastActionText = `${leaving.name} left the room.`;
    this.io.to(state.roomCode).emit('room_updated', state);
  }

  private handleDisconnect(socket: GameSocket) {
    const ref = this.socketToRoom.get(socket.id);
    if (!ref) return;
    this.socketToRoom.delete(socket.id);

    const record = this.rooms.get(ref.roomCode);
    if (!record) return;
    const { state } = record;
    const player = state.players.find((p) => p.id === ref.playerId);
    if (!player) return;

    player.isConnected = false;
    state.lastActionText = `${player.name} disconnected (waiting for reconnect)...`;
    this.io.to(state.roomCode).emit('room_updated', state);

    const anyHumanConnected = state.players.some((p) => !p.isBot && p.isConnected);
    if (!anyHumanConnected) {
      if (record.cleanupTimer) clearTimeout(record.cleanupTimer);
      record.cleanupTimer = setTimeout(() => {
        this.purgeRoom(record);
      }, EMPTY_ROOM_GRACE_MS);
    }
  }

  private scheduleTimers(record: RoomRecord, minBotDelayMs = 1050) {
    const { state } = record;
    if (state.phase !== 'playing' || !state.currentTurnColor) return;

    const currentPlayer = state.players.find((p) => p.color === state.currentTurnColor);
    if (!currentPlayer) return;

    if (currentPlayer.isBot) {
      this.scheduleBotMove(record, currentPlayer, minBotDelayMs);
      return;
    }

    // Timer disabled (0) -> do not schedule timeout
    if (state.turnDurationMs <= 0) return;

    const msUntilDeadline = state.turnDeadline
      ? Math.max(500, state.turnDeadline - Date.now())
      : state.turnDurationMs;

    record.turnTimer = setTimeout(() => {
      if (state.phase !== 'playing' || state.currentTurnColor !== currentPlayer.color) return;

      const hasPlayablePending =
        state.gameType === 'isto' &&
        (state.pendingRolls ?? []).some((v) => getValidTokenIds(currentPlayer, v, 'isto').length > 0);

      if (
        hasPlayablePending ||
        (state.hasRolled && state.diceValue !== null && state.validTokenIds.length > 0)
      ) {
        currentPlayer.missedTurns += 1;
        this.clearTimers(record);
        const best = chooseBestBotMove(state, currentPlayer, state.botDifficulty);
        const movePayload = applyTokenMove(state, best.tokenId, Date.now(), best.rollIndex);
        this.emitMoveResult(record, movePayload);
        return;
      }

      const { botTakeover } = advanceTurnOnTimeout(state);
      this.io.to(state.roomCode).emit('turn_changed', {
        gameState: state,
        reason: botTakeover ? 'bot_takeover' : 'timeout',
      });
      this.scheduleTimers(record);
    }, msUntilDeadline);
  }

  private scheduleBotMove(record: RoomRecord, bot: PlayerState, delayMs = 1050) {
    const { state } = record;
    record.botTimer = setTimeout(() => {
      if (state.phase !== 'playing' || state.currentTurnColor !== bot.color) return;

      const rollsLeft =
        state.gameType === 'isto'
          ? (state.rollsLeft ?? (state.hasRolled ? 0 : 1))
          : state.hasRolled
            ? 0
            : 1;

      if (rollsLeft > 0) {
        const value = this.rollForPlayer(record, bot);
        const rollPayload = applyDiceRoll(state, value);
        this.io.to(state.roomCode).emit('dice_rolled', rollPayload);
        this.scheduleTimers(record);
        return;
      }

      if (state.hasRolled && (state.validTokenIds.length > 0 || (state.pendingRolls?.length ?? 0) > 0)) {
        const best = chooseBestBotMove(state, bot, state.botDifficulty);
        const movePayload = applyTokenMove(state, best.tokenId, Date.now(), best.rollIndex);
        this.emitMoveResult(record, movePayload);
      }
    }, delayMs);
  }

  private emitMoveResult(record: RoomRecord, movePayload: MoveResultPayload) {
    const { state } = record;
    this.io.to(state.roomCode).emit('token_moved', movePayload);
    if (movePayload.gameFinished) {
      this.io.to(state.roomCode).emit('game_finished', state);
      if (record.postMatchTimer) clearTimeout(record.postMatchTimer);
      record.postMatchTimer = setTimeout(() => {
        if (state.phase === 'finished') {
          this.onCallEnd(state.roomCode);
        }
      }, POST_MATCH_CALL_END_MS);
    } else {
      const animWaitMs = Math.max(1050, movePayload.pathProgresses.length * 145 + 320);
      this.scheduleTimers(record, animWaitMs);
    }
  }

  private purgeRoom(record: RoomRecord) {
    this.clearTimers(record);
    this.clearLifecycleTimers(record);
    this.rooms.delete(record.state.roomCode);
    this.onCallEnd(record.state.roomCode);
  }

  private clearLifecycleTimers(record: RoomRecord) {
    if (record.cleanupTimer) {
      clearTimeout(record.cleanupTimer);
      record.cleanupTimer = null;
    }
    if (record.postMatchTimer) {
      clearTimeout(record.postMatchTimer);
      record.postMatchTimer = null;
    }
  }

  private clearTimers(record: RoomRecord) {
    if (record.turnTimer) {
      clearTimeout(record.turnTimer);
      record.turnTimer = null;
    }
    if (record.botTimer) {
      clearTimeout(record.botTimer);
      record.botTimer = null;
    }
    if (record.autoMoveTimer) {
      clearTimeout(record.autoMoveTimer);
      record.autoMoveTimer = null;
    }
  }

  hasPlayerSession(roomCode: string, sessionId: string): boolean {
    const record = this.rooms.get(roomCode.trim().toUpperCase());
    if (!record) return false;
    return record.state.players.some((p) => !p.isBot && p.sessionId === sessionId);
  }

  private sortPlayersBySeat(state: GameState) {
    const order = MODE_COLORS[state.mode];
    state.players.sort((a, b) => order.indexOf(a.color) - order.indexOf(b.color));
  }

  private generateUniqueRoomCode(): string {
    for (let attempt = 0; attempt < 20; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase();
  }
}

function sanitizeName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, 18);
}

function sanitizeSessionId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim();
  if (clean.length < 2 || clean.length > 128 || clean.startsWith('bot-')) {
    return null;
  }
  return clean;
}

function sanitizeGameType(raw?: string): GameType {
  if (raw === 'isto' || raw === 'snakes') return raw;
  return 'ludo';
}

function sanitizeTurnDuration(ms?: number): number {
  if (typeof ms === 'number' && (ALLOWED_TURN_DURATIONS as readonly number[]).includes(ms)) {
    return ms;
  }
  return DEFAULT_TURN_DURATION_MS;
}
