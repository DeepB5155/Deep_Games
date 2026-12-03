import type { GameType, PlayerColor } from './types.js';
import type { GridCoord } from './board.js';
import { getTokenCoord } from './board.js';
import { SNAKES_FINISH_PROGRESS, getSnakesCoord } from './snakesBoard.js';

export const ISTO_FINISH_PROGRESS = 24;

/**
 * 16-square counter-clockwise outer ring on a 5x5 Isto board (row 0..4, col 0..4).
 * Index 0 is Red's crossed (X) home base at bottom-middle (4, 2).
 */
export const ISTO_OUTER_TRACK: GridCoord[] = [
  { row: 4, col: 2 }, // 0: Red Start (X Safe)
  { row: 4, col: 3 }, // 1
  { row: 4, col: 4 }, // 2: Bottom-Right Corner
  { row: 3, col: 4 }, // 3: Blue Inner Entry Turn
  { row: 2, col: 4 }, // 4: Blue Start (X Safe)
  { row: 1, col: 4 }, // 5
  { row: 0, col: 4 }, // 6: Top-Right Corner
  { row: 0, col: 3 }, // 7: Yellow Inner Entry Turn
  { row: 0, col: 2 }, // 8: Yellow Start (X Safe)
  { row: 0, col: 1 }, // 9
  { row: 0, col: 0 }, // 10: Top-Left Corner
  { row: 1, col: 0 }, // 11: Green Inner Entry Turn
  { row: 2, col: 0 }, // 12: Green Start (X Safe)
  { row: 3, col: 0 }, // 13
  { row: 4, col: 0 }, // 14: Bottom-Left Corner
  { row: 4, col: 1 }, // 15: Red Inner Entry Turn
];

/**
 * 8-square clockwise inner loop (progress 16..23) surrounding Center Home (2, 2).
 */
export const ISTO_INNER_TRACK: GridCoord[] = [
  { row: 3, col: 1 }, // 0: Red enters here (from 4,1)
  { row: 2, col: 1 }, // 1: Green final inner square -> (2,2)
  { row: 1, col: 1 }, // 2: Green enters here (from 1,0)
  { row: 1, col: 2 }, // 3: Yellow final inner square -> (2,2)
  { row: 1, col: 3 }, // 4: Yellow enters here (from 0,3)
  { row: 2, col: 3 }, // 5: Blue final inner square -> (2,2)
  { row: 3, col: 3 }, // 6: Blue enters here (from 3,4)
  { row: 3, col: 2 }, // 7: Red final inner square -> (2,2)
];

export const ISTO_OUTER_START_OFFSET: Record<PlayerColor, number> = {
  red: 0,
  blue: 4,
  yellow: 8,
  green: 12,
};

export const ISTO_INNER_START_OFFSET: Record<PlayerColor, number> = {
  red: 0,
  green: 2,
  yellow: 4,
  blue: 6,
};

/**
 * The 4 crossed (X) start houses on the outer ring are safe zones.
 */
export const ISTO_SAFE_OUTER_INDICES = new Set<number>([0, 4, 8, 12]);

export const ISTO_HOME_COORD: GridCoord = { row: 2, col: 2 };

export const ISTO_HOME_POCKET_COORDS: Record<PlayerColor, GridCoord> = {
  red: { row: 2.28, col: 2 },
  green: { row: 2, col: 1.72 },
  yellow: { row: 1.72, col: 2 },
  blue: { row: 2, col: 2.28 },
};

export function getIstoOuterIndex(color: PlayerColor, progress: number): number | null {
  if (progress < 0 || progress > 15) return null;
  return (ISTO_OUTER_START_OFFSET[color] + progress) % 16;
}

export function getIstoInnerIndex(color: PlayerColor, progress: number): number | null {
  if (progress < 16 || progress > 23) return null;
  return (ISTO_INNER_START_OFFSET[color] + (progress - 16)) % 8;
}

export function getIstoTokenCoord(color: PlayerColor, progress: number): GridCoord {
  if (progress <= 0) {
    return ISTO_OUTER_TRACK[ISTO_OUTER_START_OFFSET[color]];
  }
  if (progress <= 15) {
    const outerIdx = (ISTO_OUTER_START_OFFSET[color] + progress) % 16;
    return ISTO_OUTER_TRACK[outerIdx];
  }
  if (progress <= 23) {
    const innerIdx = (ISTO_INNER_START_OFFSET[color] + (progress - 16)) % 8;
    return ISTO_INNER_TRACK[innerIdx];
  }
  return ISTO_HOME_POCKET_COORDS[color];
}

export function getFinishProgress(gameType: GameType = 'ludo'): number {
  if (gameType === 'isto') return ISTO_FINISH_PROGRESS;
  if (gameType === 'snakes') return SNAKES_FINISH_PROGRESS;
  return 56;
}

export function getTokenCoordForGame(
  gameType: GameType,
  color: PlayerColor,
  tokenId: number,
  progress: number
): GridCoord {
  if (gameType === 'isto') return getIstoTokenCoord(color, progress);
  if (gameType === 'snakes') return getSnakesCoord(progress);
  return getTokenCoord(color, tokenId, progress);
}
