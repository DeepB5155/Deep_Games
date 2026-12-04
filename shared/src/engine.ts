import { SAFE_TRACK_INDICES, getGlobalTrackIndex } from './board.js';
import {
  ISTO_FINISH_PROGRESS,
  ISTO_SAFE_OUTER_INDICES,
  getFinishProgress,
  getIstoInnerIndex,
  getIstoOuterIndex,
} from './istoBoard.js';
import {
  SNAKES_FINISH_PROGRESS,
  SNAKES_LADDER_MAP,
  SNAKES_SERPENT_MAP,
} from './snakesBoard.js';
import type {
  BotDifficulty,
  DiceMode,
  DiceRollPayload,
  GameMode,
  GameState,
  GameType,
  GameVariant,
  MoveResultPayload,
  PlayerColor,
  PlayerState,
  TokenState,
} from './types.js';

export const DEFAULT_TURN_DURATION_MS = 20_000;
export const ALLOWED_TURN_DURATIONS = [15_000, 20_000, 30_000, 0] as const;

export function createInitialTokens(
  color: PlayerColor,
  variant: GameVariant,
  gameType: GameType = 'ludo'
): TokenState[] {
  if (gameType === 'snakes') {
    return [{ id: 0, color, progress: 1 }];
  }
  if (gameType === 'isto') {
    const count = variant === 'quick' ? 2 : 4;
    return Array.from({ length: count }, (_, id) => ({
      id,
      color,
      progress: 0,
    }));
  }
  if (variant === 'quick') {
    return [
      { id: 0, color, progress: 0 },
      { id: 1, color, progress: -1 },
    ];
  }
  return [
    { id: 0, color, progress: -1 },
    { id: 1, color, progress: -1 },
    { id: 2, color, progress: -1 },
    { id: 3, color, progress: -1 },
  ];
}

export interface CreateGameStateOptions {
  gameType?: GameType;
  diceMode?: DiceMode;
  turnDurationMs?: number;
  botDifficulty?: BotDifficulty;
  autoMoveSingle?: boolean;
}

export function createInitialGameState(
  roomCode: string,
  mode: GameMode,
  variant: GameVariant,
  players: PlayerState[],
  options: CreateGameStateOptions = {}
): GameState {
  const gameType: GameType = options.gameType ?? 'ludo';
  return {
    roomCode,
    gameType,
    mode,
    variant,
    diceMode: options.diceMode ?? 'random',
    botDifficulty: options.botDifficulty ?? 'medium',
    autoMoveSingle: options.autoMoveSingle ?? true,
    phase: 'lobby',
    players,
    currentTurnColor: null,
    diceValue: null,
    hasRolled: false,
    validTokenIds: [],
    consecutiveSixes: 0,
    turnDeadline: null,
    turnDurationMs: options.turnDurationMs ?? DEFAULT_TURN_DURATION_MS,
    lastActionText: 'Waiting in lobby...',
    winnerOrder: [],
  };
}

function shuffleInPlace<T>(arr: T[], randFloat: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(randFloat() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Creates a 18-face shuffled dice shoe (3 copies of 1..6) for Fairer Dice mode.
 */
export function createDiceShoe(randFloat: () => number = Math.random): number[] {
  const shoe: number[] = [];
  for (let copy = 0; copy < 3; copy++) {
    for (let face = 1; face <= 6; face++) {
      shoe.push(face);
    }
  }
  return shuffleInPlace(shoe, randFloat);
}

/**
 * Creates a 16-throw shuffled 4-cowrie shoe preserving exact binomial odds:
 * 1x8, 4x1, 6x2, 4x3, 1x4.
 */
export function createIstoShoe(randFloat: () => number = Math.random): number[] {
  const shoe = [8, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 4];
  return shuffleInPlace(shoe, randFloat);
}

export function rollRandomCowries(randFloat: () => number = Math.random): number {
  let mouthsUp = 0;
  for (let i = 0; i < 4; i++) {
    if (randFloat() < 0.5) mouthsUp += 1;
  }
  return mouthsUp === 0 ? 8 : mouthsUp;
}

/**
 * Draws a face from the player's shoe, refilling when empty.
 * When consecutiveSixes >= 2, prevents dealing a 3rd six by swapping with a non-6 in the shoe.
 */
export function drawFromDiceShoe(
  shoe: number[],
  consecutiveSixes: number,
  randFloat: () => number = Math.random
): number {
  if (shoe.length === 0) {
    shoe.push(...createDiceShoe(randFloat));
  }

  let face = shoe.pop()!;
  if (consecutiveSixes >= 2 && face === 6) {
    const swapIdx = shoe.findIndex((f) => f !== 6);
    if (swapIdx !== -1) {
      const replacement = shoe[swapIdx];
      shoe[swapIdx] = 6;
      face = replacement;
    } else {
      shoe.length = 0;
      shoe.push(...createDiceShoe(randFloat));
      const idx = shoe.findIndex((f) => f !== 6);
      face = idx !== -1 ? shoe.splice(idx, 1)[0] : 1;
    }
  }
  return face;
}

/**
 * Draws a 4-cowrie outcome from the player's Isto shoe, capping 3rd consecutive bonus roll (4/8).
 */
export function drawFromIstoShoe(
  shoe: number[],
  consecutiveBonus: number,
  randFloat: () => number = Math.random
): number {
  if (shoe.length === 0) {
    shoe.push(...createIstoShoe(randFloat));
  }

  let val = shoe.pop()!;
  if (consecutiveBonus >= 2 && (val === 4 || val === 8)) {
    const swapIdx = shoe.findIndex((v) => v !== 4 && v !== 8);
    if (swapIdx !== -1) {
      const replacement = shoe[swapIdx];
      shoe[swapIdx] = val;
      val = replacement;
    } else {
      shoe.length = 0;
      shoe.push(...createIstoShoe(randFloat));
      const idx = shoe.findIndex((v) => v !== 4 && v !== 8);
      val = idx !== -1 ? shoe.splice(idx, 1)[0] : 2;
    }
  }
  return val;
}

export function isValidRollForGame(gameType: GameType, diceValue: number): boolean {
  if (gameType === 'isto') {
    return diceValue === 1 || diceValue === 2 || diceValue === 3 || diceValue === 4 || diceValue === 8;
  }
  return diceValue >= 1 && diceValue <= 6;
}

export function isBonusRollValue(gameType: GameType, diceValue: number): boolean {
  if (gameType === 'isto') {
    return diceValue === 4 || diceValue === 8;
  }
  return diceValue === 6;
}

/**
 * Prevents impossible deadlocks in Isto if all opponents have vacated the outer track
 * or if every unfinished player is blocked with all remaining tokens parked on progress 15.
 */
export function refreshIstoUnlocks(state: GameState): boolean {
  if (state.gameType !== 'isto') return false;
  const unfinished = state.players.filter((p) => p.finishedRank === null);
  let unlockedAny = false;

  for (const player of unfinished) {
    if (player.hasCaptured) continue;
    const oppHasOuter = unfinished.some(
      (opp) =>
        opp.color !== player.color &&
        opp.tokens.some((t) => t.progress >= 0 && t.progress <= 15)
    );
    if (!oppHasOuter) {
      player.hasCaptured = true;
      unlockedAny = true;
    }
  }

  // Mutual stall guard: nobody has captured and every unfinished player has all remaining outer tokens stuck at 15
  if (unfinished.length >= 2 && unfinished.every((p) => !p.hasCaptured)) {
    const everyoneStuckAtGate = unfinished.every((p) =>
      p.tokens.every((t) => t.progress === ISTO_FINISH_PROGRESS || t.progress === 15)
    );
    if (everyoneStuckAtGate) {
      for (const p of unfinished) {
        p.hasCaptured = true;
      }
      unlockedAny = true;
    }
  }

  return unlockedAny;
}

export function getValidTokenIds(
  player: PlayerState,
  diceValue: number,
  gameType: GameType = 'ludo'
): number[] {
  const valid: number[] = [];
  if (gameType === 'snakes') {
    for (const token of player.tokens) {
      if (token.progress < SNAKES_FINISH_PROGRESS && token.progress + diceValue <= SNAKES_FINISH_PROGRESS) {
        valid.push(token.id);
      }
    }
    return valid;
  }
  if (gameType === 'isto') {
    const unlocked = Boolean(player.hasCaptured);
    for (const token of player.tokens) {
      if (token.progress === ISTO_FINISH_PROGRESS) continue;
      if (!unlocked) {
        // While Cut 1 is locked, outer-track tokens loop continuously around the 16-square ring
        valid.push(token.id);
        continue;
      }
      const target = token.progress + diceValue;
      if (target > ISTO_FINISH_PROGRESS) continue;
      valid.push(token.id);
    }
    return valid;
  }

  for (const token of player.tokens) {
    if (token.progress === 56) continue;
    if (token.progress === -1) {
      if (diceValue === 6) valid.push(token.id);
    } else if (token.progress + diceValue <= 56) {
      valid.push(token.id);
    }
  }
  return valid;
}

export function getNextUnfinishedColor(
  players: PlayerState[],
  currentColor: PlayerColor | null
): PlayerColor | null {
  const unfinished = players.filter((p) => p.finishedRank === null);
  if (unfinished.length === 0) return null;
  if (!currentColor) return unfinished[0].color;

  const currentIdx = players.findIndex((p) => p.color === currentColor);
  for (let offset = 1; offset <= players.length; offset++) {
    const candidate = players[(currentIdx + offset) % players.length];
    if (candidate.finishedRank === null) {
      return candidate.color;
    }
  }
  return null;
}

function computeNextDeadline(state: GameState, now: number): number | null {
  if (!state.currentTurnColor || state.turnDurationMs <= 0) return null;
  return now + state.turnDurationMs;
}

function syncSelectedIstoRoll(state: GameState, preferredIndex?: number): void {
  const pending = state.pendingRolls ?? [];
  if (pending.length === 0 || !state.currentTurnColor) {
    state.selectedRollIndex = null;
    state.diceValue = null;
    state.hasRolled = false;
    state.validTokenIds = [];
    return;
  }

  const player = state.players.find((p) => p.color === state.currentTurnColor);
  if (!player) return;

  let chosenIdx = -1;
  if (
    preferredIndex !== undefined &&
    preferredIndex >= 0 &&
    preferredIndex < pending.length &&
    getValidTokenIds(player, pending[preferredIndex], 'isto').length > 0
  ) {
    chosenIdx = preferredIndex;
  } else {
    chosenIdx = pending.findIndex((val) => getValidTokenIds(player, val, 'isto').length > 0);
  }

  if (chosenIdx === -1) {
    chosenIdx = pending.length - 1;
  }

  state.selectedRollIndex = chosenIdx;
  state.diceValue = pending[chosenIdx];
  state.hasRolled = true;
  state.validTokenIds = getValidTokenIds(player, pending[chosenIdx], 'isto');
}

export function selectIstoRoll(state: GameState, rollIndex: number): boolean {
  if (state.gameType !== 'isto' || state.phase !== 'playing' || !state.currentTurnColor) {
    return false;
  }
  const pending = state.pendingRolls ?? [];
  if (rollIndex < 0 || rollIndex >= pending.length) return false;

  const player = state.players.find((p) => p.color === state.currentTurnColor);
  if (!player) return false;

  const valid = getValidTokenIds(player, pending[rollIndex], 'isto');
  if (valid.length === 0) return false;

  state.selectedRollIndex = rollIndex;
  state.diceValue = pending[rollIndex];
  state.hasRolled = true;
  state.validTokenIds = valid;
  return true;
}

export function startGame(state: GameState, now = Date.now()): GameState {
  const gameType: GameType = state.gameType ?? 'ludo';
  state.gameType = gameType;
  for (const p of state.players) {
    p.finishedRank = null;
    p.missedTurns = 0;
    p.hasCaptured = gameType === 'isto' ? false : undefined;
    p.tokens = createInitialTokens(p.color, state.variant, gameType);
  }
  state.phase = 'playing';
  state.winnerOrder = [];
  state.currentTurnColor = state.players[0]?.color ?? null;
  state.diceValue = null;
  state.pendingRolls = gameType === 'isto' ? [] : undefined;
  state.selectedRollIndex = gameType === 'isto' ? null : undefined;
  state.rollsLeft = gameType === 'isto' ? 1 : undefined;
  state.hasRolled = false;
  state.validTokenIds = [];
  state.consecutiveSixes = 0;
  state.turnDeadline = computeNextDeadline(state, now);
  const startLabel =
    gameType === 'isto' ? 'Isto' : gameType === 'snakes' ? 'Snakes & Ladders' : 'Ludo';
  state.lastActionText = state.currentTurnColor
    ? `${startLabel} started! ${capitalize(state.currentTurnColor)}'s turn.`
    : 'Game started!';
  return state;
}

export function applyDiceRoll(
  state: GameState,
  diceValue: number,
  now = Date.now()
): DiceRollPayload {
  const gameType: GameType = state.gameType ?? 'ludo';
  if (state.phase !== 'playing' || !state.currentTurnColor) {
    throw new Error('Game is not active');
  }
  if (!isValidRollForGame(gameType, diceValue)) {
    throw new Error('Invalid dice value');
  }

  if (gameType === 'isto') {
    const rollsLeft = state.rollsLeft ?? (state.hasRolled ? 0 : 1);
    if (rollsLeft <= 0) {
      throw new Error('No throws remaining for this turn');
    }

    refreshIstoUnlocks(state);
    const player = state.players.find((p) => p.color === state.currentTurnColor);
    if (!player) throw new Error('Active player not found');

    const rollingColor = player.color;
    const isBonus = isBonusRollValue('isto', diceValue);
    const nextSixes = isBonus ? state.consecutiveSixes + 1 : 0;

    if (state.diceMode === 'random' && nextSixes >= 3) {
      const nextColor = getNextUnfinishedColor(state.players, rollingColor);
      state.currentTurnColor = nextColor;
      state.pendingRolls = [];
      state.selectedRollIndex = null;
      state.rollsLeft = 1;
      state.diceValue = null;
      state.hasRolled = false;
      state.validTokenIds = [];
      state.consecutiveSixes = 0;
      state.turnDeadline = computeNextDeadline(state, now);
      state.lastActionText = `${player.name} threw 3 bonus throws! Turn forfeited.`;

      return {
        playerColor: rollingColor,
        value: diceValue,
        validTokenIds: [],
        threeSixesForfeit: true,
        autoPassNoMoves: false,
        gameState: state,
      };
    }

    const pending = [...(state.pendingRolls ?? []), diceValue];
    const nextRollsLeft = rollsLeft - 1 + (isBonus ? 1 : 0);
    state.pendingRolls = pending;
    state.rollsLeft = nextRollsLeft;
    state.consecutiveSixes = nextSixes;

    const anyLegalMove = pending.some((val) => getValidTokenIds(player, val, 'isto').length > 0);
    if (nextRollsLeft === 0 && !anyLegalMove) {
      const nextColor = getNextUnfinishedColor(state.players, rollingColor);
      state.currentTurnColor = nextColor;
      state.pendingRolls = [];
      state.selectedRollIndex = null;
      state.rollsLeft = 1;
      state.diceValue = null;
      state.hasRolled = false;
      state.validTokenIds = [];
      state.consecutiveSixes = 0;
      state.turnDeadline = computeNextDeadline(state, now);
      state.lastActionText = `${player.name} threw ${diceValue} — no legal moves.`;

      return {
        playerColor: rollingColor,
        value: diceValue,
        validTokenIds: [],
        threeSixesForfeit: false,
        autoPassNoMoves: true,
        gameState: state,
      };
    }

    syncSelectedIstoRoll(state, pending.length - 1);
    state.turnDeadline = computeNextDeadline(state, now);
    state.lastActionText = isBonus
      ? `${player.name} threw ${diceValue} (Isto!) — throw again or pick a move!`
      : pending.length > 1
        ? `${player.name} threw ${diceValue}! Pick which throw (${pending.join(', ')}) to move.`
        : `${player.name} threw ${diceValue}!`;

    return {
      playerColor: rollingColor,
      value: diceValue,
      validTokenIds: state.validTokenIds,
      threeSixesForfeit: false,
      autoPassNoMoves: false,
      gameState: state,
    };
  }

  if (state.hasRolled) {
    throw new Error('Dice already rolled for this turn');
  }

  const player = state.players.find((p) => p.color === state.currentTurnColor);
  if (!player) throw new Error('Active player not found');

  const rollingColor = player.color;
  const isBonus = isBonusRollValue(gameType, diceValue);
  const nextSixes = isBonus ? state.consecutiveSixes + 1 : 0;

  // Classic random mode forfeits on 3 consecutive 6s
  if (state.diceMode === 'random' && nextSixes >= 3) {
    const nextColor = getNextUnfinishedColor(state.players, rollingColor);
    state.currentTurnColor = nextColor;
    state.diceValue = null;
    state.hasRolled = false;
    state.validTokenIds = [];
    state.consecutiveSixes = 0;
    state.turnDeadline = computeNextDeadline(state, now);
    state.lastActionText = `${player.name} rolled three 6s! Turn forfeited.`;

    return {
      playerColor: rollingColor,
      value: diceValue,
      validTokenIds: [],
      threeSixesForfeit: true,
      autoPassNoMoves: false,
      gameState: state,
    };
  }

  const validTokenIds = getValidTokenIds(player, diceValue, gameType);

  if (validTokenIds.length === 0) {
    const nextColor = getNextUnfinishedColor(state.players, rollingColor);
    state.currentTurnColor = nextColor;
    state.diceValue = null;
    state.hasRolled = false;
    state.validTokenIds = [];
    state.consecutiveSixes = 0;
    state.turnDeadline = computeNextDeadline(state, now);
    state.lastActionText = `${player.name} rolled ${diceValue} — no legal moves.`;

    return {
      playerColor: rollingColor,
      value: diceValue,
      validTokenIds: [],
      threeSixesForfeit: false,
      autoPassNoMoves: true,
      gameState: state,
    };
  }

  state.diceValue = diceValue;
  state.hasRolled = true;
  state.validTokenIds = validTokenIds;
  state.consecutiveSixes = nextSixes;
  state.turnDeadline = computeNextDeadline(state, now);
  state.lastActionText = `${player.name} rolled a ${diceValue}!`;

  return {
    playerColor: rollingColor,
    value: diceValue,
    validTokenIds,
    threeSixesForfeit: false,
    autoPassNoMoves: false,
    gameState: state,
  };
}

export function applyTokenMove(
  state: GameState,
  tokenId: number,
  now = Date.now(),
  rollIndex?: number
): MoveResultPayload {
  const gameType: GameType = state.gameType ?? 'ludo';
  const finishProgress = getFinishProgress(gameType);

  if (state.phase !== 'playing' || !state.currentTurnColor) {
    throw new Error('Game is not active');
  }

  const player = state.players.find((p) => p.color === state.currentTurnColor);
  if (!player) throw new Error('Active player not found');

  const token = player.tokens.find((t) => t.id === tokenId);
  if (!token) throw new Error('Token not found');

  let dice: number;
  let remainingRolls: number[] = [];

  if (gameType === 'isto') {
    const pending =
      state.pendingRolls && state.pendingRolls.length > 0
        ? [...state.pendingRolls]
        : state.diceValue !== null
          ? [state.diceValue]
          : [];
    const chosenIdx = rollIndex ?? state.selectedRollIndex ?? 0;
    if (chosenIdx < 0 || chosenIdx >= pending.length) {
      throw new Error('Roll the cowries first');
    }
    const candidateDice = pending[chosenIdx];
    if (!getValidTokenIds(player, candidateDice, 'isto').includes(tokenId)) {
      throw new Error('Selected token cannot move');
    }
    dice = candidateDice;
    pending.splice(chosenIdx, 1);
    remainingRolls = pending;
  } else {
    if (!state.hasRolled || state.diceValue === null) {
      throw new Error('Roll the dice first');
    }
    if (!state.validTokenIds.includes(tokenId)) {
      throw new Error('Selected token cannot move');
    }
    dice = state.diceValue;
  }

  const fromProgress = token.progress;
  const isLockedIstoWrap =
    gameType === 'isto' && !player.hasCaptured && fromProgress <= 15 && fromProgress + dice > 15;
  let toProgress =
    fromProgress === -1
      ? 0
      : gameType === 'isto'
        ? getIstoNextProgress(fromProgress, dice, Boolean(player.hasCaptured))
        : fromProgress + dice;

  const pathProgresses: number[] = [];
  if (fromProgress === -1) {
    pathProgresses.push(0);
  } else {
    for (let step = 1; step <= dice; step++) {
      pathProgresses.push(isLockedIstoWrap ? (fromProgress + step) % 16 : fromProgress + step);
    }
  }

  let ladderClimb: { from: number; to: number } | undefined;
  let snakeBite: { from: number; to: number } | undefined;

  if (gameType === 'snakes') {
    const ladderTo = SNAKES_LADDER_MAP.get(toProgress);
    const snakeTo = SNAKES_SERPENT_MAP.get(toProgress);
    if (ladderTo !== undefined) {
      ladderClimb = { from: toProgress, to: ladderTo };
      toProgress = ladderTo;
      pathProgresses.push(ladderTo);
    } else if (snakeTo !== undefined) {
      snakeBite = { from: toProgress, to: snakeTo };
      toProgress = snakeTo;
      pathProgresses.push(snakeTo);
    }
  }

  token.progress = toProgress;

  // Check captures on non-safe track squares (Ludo & Isto)
  const captured: { color: PlayerColor; tokenId: number }[] = [];
  let unlockedInnerNow = false;

  if (gameType === 'isto') {
    const landingOuterIdx = getIstoOuterIndex(player.color, toProgress);
    const landingInnerIdx = getIstoInnerIndex(player.color, toProgress);

    const captureTarget: { ring: 'outer' | 'inner'; idx: number } | null =
      landingOuterIdx !== null && !ISTO_SAFE_OUTER_INDICES.has(landingOuterIdx)
        ? { ring: 'outer', idx: landingOuterIdx }
        : landingInnerIdx !== null
          ? { ring: 'inner', idx: landingInnerIdx }
          : null;

    if (captureTarget) {
      for (const opp of state.players) {
        if (opp.color === player.color) continue;
        // Traditional Pair Safe (Jodi) rule: 2+ same-color tokens on a square cannot be captured
        const oppOnSquare = getIstoTokensAtSameSquare(opp, captureTarget.ring, captureTarget.idx);
        if (oppOnSquare.length === 1) {
          oppOnSquare[0].progress = 0;
          captured.push({ color: opp.color, tokenId: oppOnSquare[0].id });
        }
      }
    }

    if (captured.length > 0 && !player.hasCaptured) {
      player.hasCaptured = true;
      unlockedInnerNow = true;
    }
  } else if (gameType === 'ludo' && toProgress >= 0 && toProgress <= 50) {
    const landingTrackIdx = getGlobalTrackIndex(player.color, toProgress);
    if (landingTrackIdx !== null && !SAFE_TRACK_INDICES.has(landingTrackIdx)) {
      for (const opp of state.players) {
        if (opp.color === player.color) continue;
        for (const oppToken of opp.tokens) {
          const oppTrackIdx = getGlobalTrackIndex(opp.color, oppToken.progress);
          if (oppTrackIdx !== null && oppTrackIdx === landingTrackIdx) {
            oppToken.progress = -1;
            captured.push({ color: opp.color, tokenId: oppToken.id });
          }
        }
      }
    }
  }

  const reachedHome = toProgress === finishProgress;
  const playerFinished = player.tokens.every((t) => t.progress === finishProgress);

  if (playerFinished && player.finishedRank === null) {
    player.finishedRank = state.winnerOrder.length + 1;
    state.winnerOrder.push(player.color);
  }

  if (gameType === 'isto') {
    refreshIstoUnlocks(state);
  }

  const unfinished = state.players.filter((p) => p.finishedRank === null);
  let bonusRoll = false;
  const gameFinished = unfinished.length <= 1;

  if (gameFinished) {
    for (const rem of unfinished) {
      rem.finishedRank = state.winnerOrder.length + 1;
      state.winnerOrder.push(rem.color);
    }
    state.phase = 'finished';
    state.currentTurnColor = null;
    state.pendingRolls = gameType === 'isto' ? [] : undefined;
    state.selectedRollIndex = gameType === 'isto' ? null : undefined;
    state.rollsLeft = gameType === 'isto' ? 0 : undefined;
    state.diceValue = null;
    state.hasRolled = false;
    state.validTokenIds = [];
    state.consecutiveSixes = 0;
    state.turnDeadline = null;
    state.lastActionText = `${player.name} finished #${player.finishedRank}! Match complete.`;
  } else if (gameType === 'isto') {
    let nextRollsLeft = state.rollsLeft ?? 0;
    const earnedMoveBonus = !playerFinished && (captured.length > 0 || reachedHome);
    if (earnedMoveBonus) {
      nextRollsLeft += 1;
    }

    const anyRemainingPlayable =
      !playerFinished &&
      remainingRolls.some((val) => getValidTokenIds(player, val, 'isto').length > 0);

    if (!playerFinished && (nextRollsLeft > 0 || anyRemainingPlayable)) {
      bonusRoll = true;
      state.currentTurnColor = player.color;
      state.pendingRolls = remainingRolls;
      state.rollsLeft = nextRollsLeft;
      syncSelectedIstoRoll(state);
      state.turnDeadline = computeNextDeadline(state, now);

      if (captured.length > 0) {
        state.lastActionText = unlockedInnerNow
          ? `${player.name} captured ${captured.map((c) => capitalize(c.color)).join(', ')} — Inner Ring unlocked! Bonus throw!`
          : `${player.name} captured ${captured.map((c) => capitalize(c.color)).join(', ')}! Bonus throw!`;
      } else if (reachedHome) {
        state.lastActionText = `${player.name} reached Home! Bonus throw!`;
      } else if (remainingRolls.length > 0) {
        state.lastActionText = `${player.name} used ${dice}. Remaining: ${remainingRolls.join(', ')}`;
      } else {
        state.lastActionText = `${player.name} used ${dice} — throw again!`;
      }
    } else {
      const nextColor = getNextUnfinishedColor(state.players, player.color);
      state.currentTurnColor = nextColor;
      state.pendingRolls = [];
      state.selectedRollIndex = null;
      state.rollsLeft = 1;
      state.diceValue = null;
      state.hasRolled = false;
      state.validTokenIds = [];
      state.consecutiveSixes = 0;
      state.turnDeadline = computeNextDeadline(state, now);
      state.lastActionText = playerFinished
        ? `${player.name} finished #${player.finishedRank}!`
        : `${player.name} moved ${dice}. ${capitalize(nextColor ?? '')}'s turn.`;
    }
  } else {
    // In fair_shoe mode, cap bonus sixes at 2 consecutive sixes per turn
    const sixBonusAllowed = state.diceMode === 'fair_shoe' ? state.consecutiveSixes < 2 : true;
    bonusRoll =
      !playerFinished &&
      ((dice === 6 && sixBonusAllowed) || captured.length > 0 || reachedHome || Boolean(ladderClimb));

    if (bonusRoll) {
      state.currentTurnColor = player.color;
      state.diceValue = null;
      state.hasRolled = false;
      state.validTokenIds = [];
      state.turnDeadline = computeNextDeadline(state, now);
      if (ladderClimb) {
        state.lastActionText = `${player.name} climbed ladder ${ladderClimb.from} → ${ladderClimb.to}! Bonus roll!`;
      } else if (captured.length > 0) {
        state.lastActionText = `${player.name} captured ${captured.map((c) => capitalize(c.color)).join(', ')}! Bonus roll!`;
      } else if (reachedHome) {
        state.lastActionText = `${player.name} reached Home! Bonus roll!`;
      } else {
        state.lastActionText = `${player.name} rolled a 6 — roll again!`;
      }
    } else {
      const nextColor = getNextUnfinishedColor(state.players, player.color);
      state.currentTurnColor = nextColor;
      state.diceValue = null;
      state.hasRolled = false;
      state.validTokenIds = [];
      state.consecutiveSixes = 0;
      state.turnDeadline = computeNextDeadline(state, now);
      state.lastActionText = playerFinished
        ? `${player.name} finished #${player.finishedRank}!`
        : snakeBite
          ? `${player.name} slid down snake ${snakeBite.from} → ${snakeBite.to}! ${capitalize(nextColor ?? '')}'s turn.`
          : `${player.name} moved${gameType === 'snakes' ? ` to ${toProgress}` : ''}. ${capitalize(nextColor ?? '')}'s turn.`;
    }
  }

  return {
    playerColor: player.color,
    tokenId,
    fromProgress,
    toProgress,
    pathProgresses,
    captured,
    ladderClimb,
    snakeBite,
    reachedHome,
    bonusRoll,
    gameFinished,
    gameState: state,
  };
}

export function advanceTurnOnTimeout(state: GameState, now = Date.now()): {
  botTakeover: boolean;
  playerName: string;
} {
  if (state.phase !== 'playing' || !state.currentTurnColor) {
    return { botTakeover: false, playerName: '' };
  }
  const player = state.players.find((p) => p.color === state.currentTurnColor);
  if (!player) return { botTakeover: false, playerName: '' };

  player.missedTurns += 1;
  let botTakeover = false;
  if (!player.isBot && player.missedTurns >= 3) {
    player.isBot = true;
    botTakeover = true;
  }

  const nextColor = getNextUnfinishedColor(state.players, player.color);
  state.currentTurnColor = nextColor;
  if (state.gameType === 'isto') {
    state.pendingRolls = [];
    state.selectedRollIndex = null;
    state.rollsLeft = 1;
  }
  state.diceValue = null;
  state.hasRolled = false;
  state.validTokenIds = [];
  state.consecutiveSixes = 0;
  state.turnDeadline = computeNextDeadline(state, now);
  state.lastActionText = botTakeover
    ? `${player.name} missed 3 turns — Bot took over!`
    : `${player.name} timed out.`;

  return { botTakeover, playerName: player.name };
}

function isThreatenedTrackIndex(
  state: GameState,
  myColor: PlayerColor,
  trackIdx: number
): boolean {
  if (SAFE_TRACK_INDICES.has(trackIdx)) return false;
  for (const opp of state.players) {
    if (opp.color === myColor) continue;
    for (const ot of opp.tokens) {
      const oppIdx = getGlobalTrackIndex(opp.color, ot.progress);
      if (oppIdx === null) continue;
      const distanceBehind = (trackIdx - oppIdx + 52) % 52;
      if (distanceBehind >= 1 && distanceBehind <= 6) {
        return true;
      }
    }
  }
  return false;
}

const ISTO_ROLL_DISTANCES = new Set<number>([1, 2, 3, 4, 8]);

function getIstoNextProgress(progress: number, dice: number, unlocked: boolean): number {
  if (!unlocked && progress <= 15) {
    return (progress + dice) % 16;
  }
  return progress + dice;
}

function getIstoTokensAtSameSquare(
  owner: PlayerState,
  ring: 'outer' | 'inner',
  squareIndex: number
): TokenState[] {
  return owner.tokens.filter((t) =>
    ring === 'outer'
      ? getIstoOuterIndex(owner.color, t.progress) === squareIndex
      : getIstoInnerIndex(owner.color, t.progress) === squareIndex
  );
}

function isThreatenedIstoSquare(
  state: GameState,
  myColor: PlayerColor,
  targetProgress: number
): boolean {
  const outerIdx = getIstoOuterIndex(myColor, targetProgress);
  if (outerIdx !== null) {
    if (ISTO_SAFE_OUTER_INDICES.has(outerIdx)) return false;
    for (const opp of state.players) {
      if (opp.color === myColor) continue;
      for (const ot of opp.tokens) {
        const oppOuter = getIstoOuterIndex(opp.color, ot.progress);
        if (oppOuter === null) continue;
        const dist = (outerIdx - oppOuter + 16) % 16;
        if (ISTO_ROLL_DISTANCES.has(dist) && (!opp.hasCaptured || ot.progress + dist <= 15)) {
          return true;
        }
      }
    }
    return false;
  }

  const innerIdx = getIstoInnerIndex(myColor, targetProgress);
  if (innerIdx !== null) {
    for (const opp of state.players) {
      if (opp.color === myColor || !opp.hasCaptured) continue;
      for (const ot of opp.tokens) {
        const oppInner = getIstoInnerIndex(opp.color, ot.progress);
        if (oppInner !== null) {
          const dist = (innerIdx - oppInner + 8) % 8;
          if (ISTO_ROLL_DISTANCES.has(dist) && ot.progress + dist <= 23) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

function scoreIstoBotTokenMove(
  state: GameState,
  player: PlayerState,
  tokenId: number,
  diceValue: number,
  difficulty: BotDifficulty
): number {
  const token = player.tokens.find((t) => t.id === tokenId);
  if (!token) return -Infinity;

  const needsCapture = !player.hasCaptured;
  const toProgress = getIstoNextProgress(token.progress, diceValue, !needsCapture);
  const wrappedOuter = needsCapture && token.progress <= 15 && token.progress + diceValue > 15;
  let score = 0;

  if (toProgress === ISTO_FINISH_PROGRESS) score += 550;
  if (!wrappedOuter && token.progress <= 15 && toProgress >= 16) score += 320;
  if (wrappedOuter) score -= 25; // Slightly prefer keeping a ready gate token unless wrapping captures

  const targetOuter = getIstoOuterIndex(player.color, toProgress);
  const targetInner = getIstoInnerIndex(player.color, toProgress);

  if (targetOuter !== null) {
    if (ISTO_SAFE_OUTER_INDICES.has(targetOuter)) {
      score += 130;
    } else {
      for (const opp of state.players) {
        if (opp.color === player.color) continue;
        // Opponent pairs (2+) are safe; only single tokens can be captured
        if (getIstoTokensAtSameSquare(opp, 'outer', targetOuter).length === 1) {
          score += needsCapture ? 950 : 600;
        }
      }

      const friendlyOnTarget = getIstoTokensAtSameSquare(player, 'outer', targetOuter).length;
      if (friendlyOnTarget >= 1) {
        score += 110; // Forming a safe pair protects both tokens
      } else if (difficulty === 'hard' && isThreatenedIstoSquare(state, player.color, toProgress)) {
        score -= 170;
      }
    }
  } else if (targetInner !== null) {
    for (const opp of state.players) {
      if (opp.color === player.color) continue;
      if (getIstoTokensAtSameSquare(opp, 'inner', targetInner).length === 1) {
        score += 620;
      }
    }
    const friendlyOnTarget = getIstoTokensAtSameSquare(player, 'inner', targetInner).length;
    if (friendlyOnTarget >= 1) {
      score += 95;
    } else if (difficulty === 'hard' && isThreatenedIstoSquare(state, player.color, toProgress)) {
      score -= 140;
    }
  }

  // Avoid crowding multiple tokens on progress 15 if still needing a capture
  if (needsCapture && toProgress === 15) {
    score -= 80;
  }

  const currOuter = getIstoOuterIndex(player.color, token.progress);
  const currInner = getIstoInnerIndex(player.color, token.progress);
  const currRingCount =
    currOuter !== null
      ? getIstoTokensAtSameSquare(player, 'outer', currOuter).length
      : currInner !== null
        ? getIstoTokensAtSameSquare(player, 'inner', currInner).length
        : 1;

  if (currOuter !== null && ISTO_SAFE_OUTER_INDICES.has(currOuter)) {
    score -= difficulty === 'hard' ? 40 : 15;
  } else if (currRingCount >= 2) {
    // Breaking a safe pair leaves the remaining token exposed if threatened
    if (difficulty === 'hard' && isThreatenedIstoSquare(state, player.color, token.progress)) {
      score -= 85;
    }
  } else if (difficulty === 'hard' && isThreatenedIstoSquare(state, player.color, token.progress)) {
    score += 65;
  }

  return score + toProgress * 4;
}

function chooseBestIstoBotToken(
  state: GameState,
  player: PlayerState,
  diceValue: number,
  validTokenIds: number[],
  difficulty: BotDifficulty
): number {
  let bestId = validTokenIds[0];
  let bestScore = -Infinity;

  for (const tokenId of validTokenIds) {
    const score = scoreIstoBotTokenMove(state, player, tokenId, diceValue, difficulty);
    if (score > bestScore) {
      bestScore = score;
      bestId = tokenId;
    }
  }

  return bestId;
}

/**
 * Picks both the best banked roll index (in Isto multi-roll turns) and token ID for a bot or timeout.
 */
export function chooseBestBotMove(
  state: GameState,
  player: PlayerState,
  difficulty: BotDifficulty = state.botDifficulty,
  randFloat: () => number = Math.random
): { rollIndex?: number; tokenId: number } {
  if (state.gameType === 'isto') {
    const pending = state.pendingRolls ?? [];
    const options: { rollIndex: number; tokenId: number; value: number }[] = [];
    for (let rIdx = 0; rIdx < pending.length; rIdx++) {
      const val = pending[rIdx];
      for (const tokenId of getValidTokenIds(player, val, 'isto')) {
        options.push({ rollIndex: rIdx, tokenId, value: val });
      }
    }

    if (options.length > 0) {
      if (difficulty === 'easy') {
        const picked = options[Math.floor(randFloat() * options.length)];
        return { rollIndex: picked.rollIndex, tokenId: picked.tokenId };
      }
      let best = options[0];
      let bestScore = -Infinity;
      for (const opt of options) {
        const score = scoreIstoBotTokenMove(state, player, opt.tokenId, opt.value, difficulty);
        if (score > bestScore) {
          bestScore = score;
          best = opt;
        }
      }
      return { rollIndex: best.rollIndex, tokenId: best.tokenId };
    }
  }

  const tokenId = chooseBestBotToken(
    state,
    player,
    state.diceValue ?? 1,
    state.validTokenIds,
    difficulty,
    randFloat
  );
  return { rollIndex: state.selectedRollIndex ?? undefined, tokenId };
}

/**
 * Picks a legal token move based on bot difficulty ('easy' | 'medium' | 'hard').
 */
export function chooseBestBotToken(
  state: GameState,
  player: PlayerState,
  diceValue: number,
  validTokenIds: number[],
  difficulty: BotDifficulty = state.botDifficulty,
  randFloat: () => number = Math.random
): number {
  if (validTokenIds.length === 1) return validTokenIds[0];

  if (difficulty === 'easy') {
    const idx = Math.floor(randFloat() * validTokenIds.length);
    return validTokenIds[idx];
  }

  if (state.gameType === 'isto') {
    return chooseBestIstoBotToken(state, player, diceValue, validTokenIds, difficulty);
  }

  let bestId = validTokenIds[0];
  let bestScore = -Infinity;

  for (const tokenId of validTokenIds) {
    const token = player.tokens.find((t) => t.id === tokenId);
    if (!token) continue;

    const toProgress = token.progress === -1 ? 0 : token.progress + diceValue;
    let score = 0;

    if (toProgress === 56) score += 500;
    if (token.progress === -1) score += 200;
    if (token.progress <= 50 && toProgress >= 51) score += 250;

    if (toProgress >= 0 && toProgress <= 50) {
      const targetIdx = getGlobalTrackIndex(player.color, toProgress);
      if (targetIdx !== null) {
        if (SAFE_TRACK_INDICES.has(targetIdx)) {
          score += 120;
        } else {
          for (const opp of state.players) {
            if (opp.color === player.color) continue;
            const hits = opp.tokens.some(
              (ot) => getGlobalTrackIndex(opp.color, ot.progress) === targetIdx
            );
            if (hits) score += 600;
          }

          // Hard mode checks whether landing leaves this pawn exposed 1..6 steps ahead of an enemy
          if (difficulty === 'hard' && isThreatenedTrackIndex(state, player.color, targetIdx)) {
            score -= 180;
          }
        }
      }
    }

    if (token.progress >= 0 && token.progress <= 50) {
      const currIdx = getGlobalTrackIndex(player.color, token.progress);
      if (currIdx !== null) {
        if (SAFE_TRACK_INDICES.has(currIdx)) {
          score -= difficulty === 'hard' ? 45 : 20;
        } else if (difficulty === 'hard' && isThreatenedTrackIndex(state, player.color, currIdx)) {
          // Escaping immediate danger is valuable
          score += 55;
        }
      }
    }

    score += toProgress;

    if (score > bestScore) {
      bestScore = score;
      bestId = tokenId;
    }
  }

  return bestId;
}

function capitalize(str: string): string {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
}
