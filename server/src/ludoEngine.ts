import crypto from 'node:crypto';

export {
  ALLOWED_TURN_DURATIONS,
  DEFAULT_TURN_DURATION_MS,
  advanceTurnOnTimeout,
  applyDiceRoll,
  applyTokenMove,
  createDiceShoe,
  createInitialGameState,
  createInitialTokens,
  createIstoShoe,
  drawFromDiceShoe,
  drawFromIstoShoe,
  getNextUnfinishedColor,
  getValidTokenIds,
  refreshIstoUnlocks,
  startGame,
} from '@ludo/shared';

export function rollFairDice(): number {
  return crypto.randomInt(1, 7);
}

/**
 * Simulates tossing 4 fair cowrie shells for Isto (0 mouths up -> 8, else 1..4).
 */
export function rollFairCowries(): number {
  let mouthsUp = 0;
  for (let i = 0; i < 4; i++) {
    mouthsUp += crypto.randomInt(0, 2);
  }
  return mouthsUp === 0 ? 8 : mouthsUp;
}
