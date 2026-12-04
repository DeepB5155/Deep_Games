import type { GridCoord, PlayerColor } from '@ludo/shared';

export type RotationSteps = 0 | 1 | 2 | 3;

const ARROW_CW_RING = ['→', '↓', '←', '↑'] as const;

const LUDO_ROTATION_BY_COLOR: Record<PlayerColor, RotationSteps> = {
  blue: 0,
  yellow: 1,
  green: 2,
  red: 3,
};

const ISTO_ROTATION_BY_COLOR: Record<PlayerColor, RotationSteps> = {
  red: 0,
  blue: 1,
  yellow: 2,
  green: 3,
};

const HUD_SEATS_BY_PERSPECTIVE: Record<
  PlayerColor,
  { top: [PlayerColor, PlayerColor]; bottom: [PlayerColor, PlayerColor] }
> = {
  red: { top: ['green', 'yellow'], bottom: ['red', 'blue'] },
  green: { top: ['yellow', 'blue'], bottom: ['green', 'red'] },
  yellow: { top: ['blue', 'red'], bottom: ['yellow', 'green'] },
  blue: { top: ['red', 'green'], bottom: ['blue', 'yellow'] },
};

/**
 * Number of clockwise 90deg steps to put `perspectiveColor`'s yard at Bottom-Left on a Ludo 15x15 board.
 */
export function getLudoRotationSteps(perspectiveColor: PlayerColor | null): RotationSteps {
  return LUDO_ROTATION_BY_COLOR[perspectiveColor ?? 'red'];
}

/**
 * Number of clockwise 90deg steps to put `perspectiveColor`'s X house at Bottom on an Isto 5x5 board.
 */
export function getIstoRotationSteps(perspectiveColor: PlayerColor | null): RotationSteps {
  return ISTO_ROTATION_BY_COLOR[perspectiveColor ?? 'red'];
}

/**
 * Returns [top-left, top-right] and [bottom-left, bottom-right] seat colors
 * so `perspectiveColor` is always positioned at Bottom-Left.
 */
export function getHudSeats(perspectiveColor: PlayerColor | null): {
  top: [PlayerColor, PlayerColor];
  bottom: [PlayerColor, PlayerColor];
} {
  return HUD_SEATS_BY_PERSPECTIVE[perspectiveColor ?? 'red'];
}

/**
 * Rotates a cell coordinate (supports fractional centers inside grid cells) by clockwise 90deg steps.
 */
export function rotateCoord(
  coord: GridCoord,
  gridSize: number,
  rotSteps: RotationSteps
): GridCoord {
  const max = gridSize - 1;
  switch (rotSteps) {
    case 1:
      return { row: coord.col, col: max - coord.row };
    case 2:
      return { row: max - coord.row, col: max - coord.col };
    case 3:
      return { row: max - coord.col, col: coord.row };
    default:
      return coord;
  }
}

/**
 * Rotates a top-left SVG box origin (x, y) of size (w, h) by clockwise 90deg steps.
 */
export function rotateSvgBox(
  x: number,
  y: number,
  w: number,
  h: number,
  gridSize: number,
  rotSteps: RotationSteps
): { x: number; y: number } {
  switch (rotSteps) {
    case 1:
      return { x: gridSize - (y + h), y: x };
    case 2:
      return { x: gridSize - (x + w), y: gridSize - (y + h) };
    case 3:
      return { x: y, y: gridSize - (x + w) };
    default:
      return { x, y };
  }
}

/**
 * Rotates a continuous SVG point (x = col-axis, y = row-axis) around the grid center.
 */
export function rotateSvgPoint(
  x: number,
  y: number,
  gridSize: number,
  rotSteps: RotationSteps
): { x: number; y: number } {
  switch (rotSteps) {
    case 1:
      return { x: gridSize - y, y: x };
    case 2:
      return { x: gridSize - x, y: gridSize - y };
    case 3:
      return { x: y, y: gridSize - x };
    default:
      return { x, y };
  }
}

export function rotateArrowGlyph(arrow: string, rotSteps: RotationSteps): string {
  const idx = ARROW_CW_RING.indexOf(arrow as (typeof ARROW_CW_RING)[number]);
  if (idx === -1) return arrow;
  return ARROW_CW_RING[(idx + rotSteps) % 4];
}
