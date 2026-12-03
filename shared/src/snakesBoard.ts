import type { GridCoord } from './board.js';

export const SNAKES_FINISH_PROGRESS = 100;

export interface BoardJump {
  from: number;
  to: number;
}

export const SNAKES_LADDERS: readonly BoardJump[] = [
  { from: 4, to: 25 },
  { from: 13, to: 46 },
  { from: 33, to: 49 },
  { from: 42, to: 63 },
  { from: 50, to: 69 },
  { from: 62, to: 81 },
  { from: 74, to: 92 },
];

export const SNAKES_SERPENTS: readonly BoardJump[] = [
  { from: 27, to: 5 },
  { from: 40, to: 3 },
  { from: 43, to: 18 },
  { from: 54, to: 31 },
  { from: 66, to: 45 },
  { from: 76, to: 58 },
  { from: 84, to: 65 },
  { from: 89, to: 53 },
  { from: 94, to: 72 },
  { from: 97, to: 78 },
  { from: 99, to: 41 },
];

export const SNAKES_LADDER_MAP = new Map<number, number>(
  SNAKES_LADDERS.map((l) => [l.from, l.to])
);

export const SNAKES_SERPENT_MAP = new Map<number, number>(
  SNAKES_SERPENTS.map((s) => [s.from, s.to])
);

/**
 * Converts square 1..100 into a 0..9 top-down SVG grid coordinate using Boustrophedon order
 * (1 = bottom-left (9,0), 10 = bottom-right (9,9), 11 = (8,9), ..., 100 = top-left (0,0)).
 */
export function getSnakesCoord(square: number): GridCoord {
  const clamped = Math.max(1, Math.min(SNAKES_FINISH_PROGRESS, Math.round(square)));
  const zeroBased = clamped - 1;
  const rowFromBottom = Math.floor(zeroBased / 10);
  const row = 9 - rowFromBottom;
  const offsetInRow = zeroBased % 10;
  const col = rowFromBottom % 2 === 0 ? offsetInRow : 9 - offsetInRow;
  return { row, col };
}
