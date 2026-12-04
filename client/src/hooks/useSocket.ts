import { useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { getServerBaseUrl } from '../lib/config';
import {
  getTokenCoordForGame,
  selectIstoRoll,
  type BotDifficulty,
  type ChatMessage,
  type ClientToServerEvents,
  type DiceMode,
  type GameMode,
  type GameState,
  type GameType,
  type GameVariant,
  type PlayerColor,
  type ReactionEvent,
  type RoomSettingsPayload,
  type ServerToClientEvents,
} from '@ludo/shared';

const SESSION_KEY = 'ludo_live_session_id';

function getOrCreateSessionId(): string {
  const existing = sessionStorage.getItem(SESSION_KEY);
  if (existing) return existing;
  const fresh = crypto.randomUUID();
  sessionStorage.setItem(SESSION_KEY, fresh);
  return fresh;
}

export interface SoundCallbacks {
  playDice: () => void;
  playHop: () => void;
  playCapture: () => void;
  playSafe: () => void;
  playWin: () => void;
  playChatPop?: () => void;
}

export function useLudoSocket(sounds: SoundCallbacks) {
  const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null);
  const [connected, setConnected] = useState(false);
  const [sessionId] = useState<string>(() => getOrCreateSessionId());
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [rollingDice, setRollingDice] = useState(false);
  const [rollPending, setRollPending] = useState(false);
  const rollPendingRef = useRef(false);
  const diceRollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rollPendingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [speechBubbles, setSpeechBubbles] = useState<
    Partial<Record<PlayerColor, { id: string; text: string }>>
  >({});
  const [reactions, setReactions] = useState<ReactionEvent[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const playerIdRef = useRef<string | null>(null);
  playerIdRef.current = playerId;

  // Visual progress override during step-by-step hopping animations
  const [animatingToken, setAnimatingToken] = useState<{
    color: PlayerColor;
    tokenId: number;
    progress: number;
    hopKey: number;
  } | null>(null);

  const [captureEffect, setCaptureEffect] = useState<{
    row: number;
    col: number;
    color: PlayerColor;
    key: number;
  } | null>(null);

  const [homeEffect, setHomeEffect] = useState<{
    color: PlayerColor;
    key: number;
  } | null>(null);

  const soundsRef = useRef(sounds);
  soundsRef.current = sounds;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const clearRollTimers = useCallback(() => {
    if (diceRollTimeoutRef.current) {
      clearTimeout(diceRollTimeoutRef.current);
      diceRollTimeoutRef.current = null;
    }
    if (rollPendingTimeoutRef.current) {
      clearTimeout(rollPendingTimeoutRef.current);
      rollPendingTimeoutRef.current = null;
    }
    rollPendingRef.current = false;
    setRollPending(false);
    setRollingDice(false);
  }, []);

  useEffect(() => {
    const serverUrl = getServerBaseUrl() || undefined;
    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(serverUrl, {
      transports: ['polling', 'websocket'],
      autoConnect: true,
    });
    socketRef.current = socket;

    let moveIntervalId: ReturnType<typeof setInterval> | null = null;
    let moveEndTimeoutId: ReturnType<typeof setTimeout> | null = null;
    const clearMoveTimers = () => {
      if (moveIntervalId) {
        clearInterval(moveIntervalId);
        moveIntervalId = null;
      }
      if (moveEndTimeoutId) {
        clearTimeout(moveEndTimeoutId);
        moveEndTimeoutId = null;
      }
    };

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => {
      setConnected(false);
      clearRollTimers();
    });

    socket.on('room_updated', (state) => {
      if (rollPendingTimeoutRef.current) {
        clearTimeout(rollPendingTimeoutRef.current);
        rollPendingTimeoutRef.current = null;
      }
      rollPendingRef.current = false;
      setRollPending(false);
      setGameState(state);
    });

    socket.on('game_started', (state) => {
      clearMoveTimers();
      clearRollTimers();
      setAnimatingToken(null);
      setGameState(state);
    });

    socket.on('dice_rolled', (payload) => {
      if (diceRollTimeoutRef.current) {
        clearTimeout(diceRollTimeoutRef.current);
        diceRollTimeoutRef.current = null;
      }
      if (rollPendingTimeoutRef.current) {
        clearTimeout(rollPendingTimeoutRef.current);
        rollPendingTimeoutRef.current = null;
      }
      rollPendingRef.current = false;
      setRollPending(false);

      soundsRef.current.playDice();
      setRollingDice(true);
      diceRollTimeoutRef.current = setTimeout(() => {
        diceRollTimeoutRef.current = null;
        setRollingDice(false);
        setGameState(payload.gameState);
        if (payload.threeSixesForfeit) {
          showToast(
            payload.gameState.gameType === 'isto'
              ? 'Three bonus throws in a row! Turn forfeited.'
              : 'Three 6s in a row! Turn forfeited.'
          );
        }
      }, 680);
    });

    socket.on('token_moved', (payload) => {
      clearMoveTimers();
      const pushSystemLog = (text: string) => {
        setMessages((prev) => [
          ...prev.slice(-49),
          {
            id: `sys-${Date.now()}-${Math.random()}`,
            senderId: 'system',
            senderName: 'Match',
            senderColor: payload.playerColor,
            text,
            timestamp: Date.now(),
            isSystem: true,
          },
        ]);
      };

      const triggerEffects = () => {
        if (payload.captured.length > 0) {
          soundsRef.current.playCapture();
          const coord = getTokenCoordForGame(
            payload.gameState.gameType ?? 'ludo',
            payload.playerColor,
            payload.tokenId,
            payload.toProgress
          );
          const key = Date.now();
          setCaptureEffect({ row: coord.row, col: coord.col, color: payload.playerColor, key });
          setTimeout(() => {
            setCaptureEffect((prev) => (prev?.key === key ? null : prev));
          }, 900);
          const actor = payload.gameState.players.find((p) => p.color === payload.playerColor);
          pushSystemLog(
            `🎯 ${actor?.name ?? payload.playerColor} captured ${payload.captured.map((c) => c.color).join(', ')}!`
          );
        }
        if (payload.ladderClimb) {
          soundsRef.current.playSafe();
          const key = Date.now() + 2;
          setHomeEffect({ color: payload.playerColor, key });
          setTimeout(() => {
            setHomeEffect((prev) => (prev?.key === key ? null : prev));
          }, 1000);
          const actor = payload.gameState.players.find((p) => p.color === payload.playerColor);
          pushSystemLog(
            `🪜 ${actor?.name ?? payload.playerColor} climbed ladder ${payload.ladderClimb.from} → ${payload.ladderClimb.to}!`
          );
        }
        if (payload.snakeBite) {
          soundsRef.current.playCapture();
          const coord = getTokenCoordForGame(
            'snakes',
            payload.playerColor,
            payload.tokenId,
            payload.toProgress
          );
          const key = Date.now() + 3;
          setCaptureEffect({ row: coord.row, col: coord.col, color: payload.playerColor, key });
          setTimeout(() => {
            setCaptureEffect((prev) => (prev?.key === key ? null : prev));
          }, 900);
          const actor = payload.gameState.players.find((p) => p.color === payload.playerColor);
          pushSystemLog(
            `🐍 ${actor?.name ?? payload.playerColor} slid down snake ${payload.snakeBite.from} → ${payload.snakeBite.to}!`
          );
        }
        if (payload.reachedHome) {
          soundsRef.current.playSafe();
          const key = Date.now() + 1;
          setHomeEffect({ color: payload.playerColor, key });
          setTimeout(() => {
            setHomeEffect((prev) => (prev?.key === key ? null : prev));
          }, 1000);
          const actor = payload.gameState.players.find((p) => p.color === payload.playerColor);
          pushSystemLog(`🏠 ${actor?.name ?? payload.playerColor} reached Home!`);
        }
      };

      const steps = payload.pathProgresses;
      if (steps.length <= 1) {
        soundsRef.current.playHop();
        triggerEffects();
        setAnimatingToken(null);
        setGameState(payload.gameState);
        return;
      }

      // Start step 0 immediately and hop cleanly at 145ms per square
      let idx = 0;
      const stepInterval = 145;
      const emitStep = () => {
        const progress = steps[idx];
        setAnimatingToken({
          color: payload.playerColor,
          tokenId: payload.tokenId,
          progress,
          hopKey: idx + 1,
        });
        soundsRef.current.playHop();
        idx += 1;

        if (idx >= steps.length) {
          if (moveIntervalId) {
            clearInterval(moveIntervalId);
            moveIntervalId = null;
          }
          moveEndTimeoutId = setTimeout(() => {
            moveEndTimeoutId = null;
            setAnimatingToken(null);
            setGameState(payload.gameState);
            triggerEffects();
          }, 140);
        }
      };

      emitStep();
      if (idx < steps.length) {
        moveIntervalId = setInterval(emitStep, stepInterval);
      }
    });

    socket.on('turn_changed', ({ gameState: nextState, reason }) => {
      clearRollTimers();
      setGameState(nextState);
      if (reason === 'bot_takeover') {
        showToast('AFK player replaced by Bot.');
      }
    });

    socket.on('game_finished', (finalState) => {
      clearMoveTimers();
      clearRollTimers();
      setAnimatingToken(null);
      setGameState(finalState);
      soundsRef.current.playWin();
    });

    socket.on('chat_message', (msg) => {
      setMessages((prev) => [...prev.slice(-49), msg]);
      if (msg.senderId !== playerIdRef.current) {
        soundsRef.current.playChatPop?.();
      }
      setSpeechBubbles((prev) => ({
        ...prev,
        [msg.senderColor]: { id: msg.id, text: msg.text },
      }));
      setTimeout(() => {
        setSpeechBubbles((prev) => {
          if (prev[msg.senderColor]?.id !== msg.id) return prev;
          const next = { ...prev };
          delete next[msg.senderColor];
          return next;
        });
      }, 3600);
    });

    socket.on('reaction', (reaction) => {
      setReactions((prev) => [...prev, reaction]);
      setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== reaction.id));
      }, 2500);
    });

    socket.on('error_toast', ({ message }) => {
      showToast(message);
    });

    return () => {
      clearMoveTimers();
      clearRollTimers();
      socket.disconnect();
    };
  }, [clearRollTimers, showToast]);

  const createRoom = useCallback(
    (
      name: string,
      mode: GameMode,
      variant: GameVariant,
      options?: {
        gameType?: GameType;
        diceMode?: DiceMode;
        turnDurationMs?: number;
        botDifficulty?: BotDifficulty;
        autoMoveSingle?: boolean;
      }
    ) =>
      new Promise<{ ok: true; roomCode: string } | { ok: false; error: string }>((resolve) => {
        socketRef.current?.emit(
          'create_room',
          { name, sessionId, mode, variant, ...options },
          (res) => {
            if (res.ok) {
              setPlayerId(res.playerId);
              setGameState(res.gameState);
              setMessages([]);
              resolve({ ok: true, roomCode: res.roomCode });
            } else {
              resolve(res);
            }
          }
        );
      }),
    [sessionId]
  );

  const joinRoom = useCallback(
    (roomCode: string, name: string) =>
      new Promise<{ ok: true; roomCode: string } | { ok: false; error: string }>((resolve) => {
        socketRef.current?.emit('join_room', { roomCode, name, sessionId }, (res) => {
          if (res.ok) {
            setPlayerId(res.playerId);
            setGameState(res.gameState);
            resolve({ ok: true, roomCode: res.roomCode });
          } else {
            resolve(res);
          }
        });
      }),
    [sessionId]
  );

  const leaveRoom = useCallback(() => {
    clearRollTimers();
    socketRef.current?.emit('leave_room');
    setGameState(null);
    setPlayerId(null);
    setMessages([]);
  }, [clearRollTimers]);

  const rollDice = useCallback(() => {
    if (rollPendingRef.current || !socketRef.current) return;
    rollPendingRef.current = true;
    setRollPending(true);
    if (rollPendingTimeoutRef.current) {
      clearTimeout(rollPendingTimeoutRef.current);
    }
    rollPendingTimeoutRef.current = setTimeout(() => {
      rollPendingTimeoutRef.current = null;
      rollPendingRef.current = false;
      setRollPending(false);
    }, 3500);
    socketRef.current.emit('roll_dice');
  }, []);

  const selectRoll = useCallback((index: number) => {
    setGameState((prev) => {
      if (!prev || prev.gameType !== 'isto') return prev;
      const next = structuredClone(prev);
      if (selectIstoRoll(next, index)) {
        return next;
      }
      return prev;
    });
    socketRef.current?.emit('select_roll', { index });
  }, []);

  return {
    connected,
    sessionId,
    playerId,
    gameState,
    rollingDice,
    rollPending,
    animatingToken,
    captureEffect,
    homeEffect,
    messages,
    speechBubbles,
    reactions,
    toast,
    showToast,
    createRoom,
    joinRoom,
    leaveRoom,
    updateSettings: (payload: RoomSettingsPayload) =>
      socketRef.current?.emit('update_settings', payload),
    selectColor: (color: PlayerColor) => socketRef.current?.emit('select_color', { color }),
    addBot: () => socketRef.current?.emit('add_bot'),
    removeBot: (color: PlayerColor) => socketRef.current?.emit('remove_bot', { color }),
    startGame: () => socketRef.current?.emit('start_game'),
    playAgain: () => socketRef.current?.emit('play_again'),
    rollDice,
    selectRoll,
    moveToken: (tokenId: number, rollIndex?: number) =>
      socketRef.current?.emit('move_token', { tokenId, rollIndex }),
    sendChat: (text: string) => socketRef.current?.emit('send_chat', { text }),
    sendReaction: (emoji: string, targetColor?: PlayerColor) =>
      socketRef.current?.emit('send_reaction', { emoji, targetColor }),
    reclaimControl: () => socketRef.current?.emit('reclaim_control'),
  };
}
