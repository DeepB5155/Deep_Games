import { useCallback, useEffect, useRef, useState } from 'react';
import {
  COLOR_PALETTE,
  MODE_COLORS,
  applyDiceRoll,
  applyTokenMove,
  chooseBestBotMove,
  createInitialGameState,
  createInitialTokens,
  drawFromDiceShoe,
  drawFromIstoShoe,
  getTokenCoordForGame,
  rollRandomCowries,
  selectIstoRoll,
  startGame,
  type BotDifficulty,
  type DiceMode,
  type GameMode,
  type GameState,
  type GameType,
  type GameVariant,
  type MoveResultPayload,
  type PlayerColor,
  type PlayerState,
} from '@ludo/shared';
import type { SoundCallbacks } from './useSocket';

export interface StartLocalOptions {
  playerName: string;
  gameType: GameType;
  mode: GameMode;
  variant: GameVariant;
  diceMode: DiceMode;
  botDifficulty: BotDifficulty;
  autoMoveSingle: boolean;
  vsBots: boolean;
}

export function useLocalLudo(sounds: SoundCallbacks) {
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [rollingDice, setRollingDice] = useState(false);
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

  const stateRef = useRef<GameState | null>(null);
  const shoesRef = useRef<Map<PlayerColor, number[]>>(new Map());
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const soundsRef = useRef(sounds);
  soundsRef.current = sounds;

  const clearAllTimers = useCallback(() => {
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
  }, []);

  useEffect(() => clearAllTimers, [clearAllTimers]);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const cloneState = (s: GameState): GameState => structuredClone(s);

  const rollForColor = (state: GameState, color: PlayerColor): number => {
    const isIsto = state.gameType === 'isto';
    if (state.diceMode === 'fair_shoe') {
      let shoe = shoesRef.current.get(color);
      if (!shoe) {
        shoe = [];
        shoesRef.current.set(color, shoe);
      }
      return isIsto
        ? drawFromIstoShoe(shoe, state.consecutiveSixes)
        : drawFromDiceShoe(shoe, state.consecutiveSixes);
    }
    return isIsto ? rollRandomCowries() : Math.floor(Math.random() * 6) + 1;
  };

  const triggerMoveEffects = useCallback((payload: MoveResultPayload) => {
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
      scheduleTimeout(() => {
        setCaptureEffect((prev) => (prev?.key === key ? null : prev));
      }, 900);
    }
    if (payload.ladderClimb) {
      soundsRef.current.playSafe();
      const key = Date.now() + 2;
      setHomeEffect({ color: payload.playerColor, key });
      scheduleTimeout(() => {
        setHomeEffect((prev) => (prev?.key === key ? null : prev));
      }, 1000);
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
      scheduleTimeout(() => {
        setCaptureEffect((prev) => (prev?.key === key ? null : prev));
      }, 900);
    }
    if (payload.reachedHome) {
      soundsRef.current.playSafe();
      const key = Date.now() + 1;
      setHomeEffect({ color: payload.playerColor, key });
      scheduleTimeout(() => {
        setHomeEffect((prev) => (prev?.key === key ? null : prev));
      }, 1000);
    }
    if (payload.gameFinished) {
      soundsRef.current.playWin();
    }
  }, [scheduleTimeout]);

  const runBotTurnIfNeeded = useCallback(
    (executeMoveFn: (tokenId: number, rollIndex?: number) => void, executeRollFn: () => void) => {
      const s = stateRef.current;
      if (!s || s.phase !== 'playing' || !s.currentTurnColor) return;
      const active = s.players.find((p) => p.color === s.currentTurnColor);
      if (!active || !active.isBot) return;

      const rollsLeft =
        s.gameType === 'isto' ? (s.rollsLeft ?? (s.hasRolled ? 0 : 1)) : s.hasRolled ? 0 : 1;

      if (rollsLeft > 0) {
        scheduleTimeout(() => {
          executeRollFn();
        }, 1000);
      } else if (s.hasRolled && (s.validTokenIds.length > 0 || (s.pendingRolls?.length ?? 0) > 0)) {
        scheduleTimeout(() => {
          const cur = stateRef.current;
          if (!cur || !cur.hasRolled) return;
          const bot = cur.players.find((p) => p.color === cur.currentTurnColor);
          if (!bot || !bot.isBot) return;
          const best = chooseBestBotMove(cur, bot, cur.botDifficulty);
          executeMoveFn(best.tokenId, best.rollIndex);
        }, 1050);
      }
    },
    [scheduleTimeout]
  );

  const executeMove = useCallback(
    (tokenId: number, rollIndex?: number) => {
      const current = stateRef.current;
      if (!current || current.phase !== 'playing' || !current.hasRolled) return;
      const chosenRollIdx = rollIndex ?? current.selectedRollIndex ?? undefined;

      const next = cloneState(current);
      if (next.gameType === 'isto' && chosenRollIdx !== undefined) {
        selectIstoRoll(next, chosenRollIdx);
      }
      if (!next.validTokenIds.includes(tokenId)) return;

      const payload = applyTokenMove(next, tokenId, Date.now(), chosenRollIdx);
      stateRef.current = next;

      const steps = payload.pathProgresses;
      if (steps.length <= 1) {
        soundsRef.current.playHop();
        triggerMoveEffects(payload);
        setAnimatingToken(null);
        setGameState(next);
        runBotTurnIfNeeded(executeMove, executeRoll);
        return;
      }

      let idx = 0;
      const stepNext = () => {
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
          scheduleTimeout(() => {
            setAnimatingToken(null);
            setGameState(next);
            triggerMoveEffects(payload);
            runBotTurnIfNeeded(executeMove, executeRoll);
          }, 140);
        } else {
          scheduleTimeout(stepNext, 145);
        }
      };
      stepNext();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [runBotTurnIfNeeded, scheduleTimeout, triggerMoveEffects]
  );

  const selectRoll = useCallback((index: number) => {
    const current = stateRef.current;
    if (!current || current.gameType !== 'isto' || current.phase !== 'playing') return;
    const next = cloneState(current);
    if (selectIstoRoll(next, index)) {
      stateRef.current = next;
      setGameState(next);
    }
  }, []);

  const executeRoll = useCallback(() => {
    const current = stateRef.current;
    if (!current || current.phase !== 'playing' || !current.currentTurnColor) {
      return;
    }

    const canRoll =
      current.gameType === 'isto'
        ? (current.rollsLeft ?? (current.hasRolled ? 0 : 1)) > 0
        : !current.hasRolled;
    if (!canRoll) return;

    const turnColor = current.currentTurnColor;
    const next = cloneState(current);
    const val = rollForColor(next, turnColor);
    const rollPayload = applyDiceRoll(next, val);
    stateRef.current = next;

    soundsRef.current.playDice();
    setRollingDice(true);

    scheduleTimeout(() => {
      setRollingDice(false);
      setGameState(next);

      const pendingCount = next.pendingRolls?.length ?? 1;
      const rollsRemaining = next.rollsLeft ?? 0;
      const canAutoMove =
        rollPayload.validTokenIds.length === 1 &&
        (next.gameType === 'snakes' ||
          (next.autoMoveSingle &&
            (next.gameType !== 'isto' || (rollsRemaining === 0 && pendingCount === 1))));

      if (canAutoMove) {
        const onlyId = rollPayload.validTokenIds[0];
        const onlyRollIdx = next.selectedRollIndex ?? undefined;
        scheduleTimeout(() => {
          executeMove(onlyId, onlyRollIdx);
        }, 600);
        return;
      }

      runBotTurnIfNeeded(executeMove, executeRoll);
    }, 680);
  }, [executeMove, runBotTurnIfNeeded, scheduleTimeout]);

  const startLocalMatch = useCallback(
    (opts: StartLocalOptions) => {
      clearAllTimers();
      shoesRef.current.clear();

      const colors = MODE_COLORS[opts.mode];
      const baseName = opts.playerName.trim() || 'Player 1';
      const players: PlayerState[] = colors.map((color, idx) => {
        const isBot = opts.vsBots && idx > 0;
        return {
          id: `local-${color}`,
          sessionId: `local-${color}`,
          name:
            idx === 0
              ? baseName
              : isBot
                ? `Bot ${COLOR_PALETTE[color].name}`
                : `${COLOR_PALETTE[color].name} Player`,
          color,
          isHost: idx === 0,
          isBot,
          isConnected: true,
          missedTurns: 0,
          finishedRank: null,
          hasCaptured: opts.gameType === 'isto' ? false : undefined,
          tokens: createInitialTokens(color, opts.variant, opts.gameType),
        };
      });

      const state = createInitialGameState('LOCAL', opts.mode, opts.variant, players, {
        gameType: opts.gameType,
        diceMode: opts.diceMode,
        turnDurationMs: 0, // Local Pass & Play never times out
        botDifficulty: opts.botDifficulty,
        autoMoveSingle: opts.autoMoveSingle,
      });
      startGame(state);
      stateRef.current = state;
      setAnimatingToken(null);
      setCaptureEffect(null);
      setHomeEffect(null);
      setGameState(state);
    },
    [clearAllTimers]
  );

  const playAgainLocal = useCallback(() => {
    const current = stateRef.current;
    if (!current) return;
    clearAllTimers();
    shoesRef.current.clear();
    const next = cloneState(current);
    startGame(next);
    stateRef.current = next;
    setAnimatingToken(null);
    setGameState(next);
  }, [clearAllTimers]);

  const leaveLocalMatch = useCallback(() => {
    clearAllTimers();
    stateRef.current = null;
    setGameState(null);
    setAnimatingToken(null);
  }, [clearAllTimers]);

  return {
    gameState,
    rollingDice,
    animatingToken,
    captureEffect,
    homeEffect,
    startLocalMatch,
    playAgainLocal,
    leaveLocalMatch,
    rollDice: executeRoll,
    selectRoll,
    moveToken: executeMove,
  };
}
