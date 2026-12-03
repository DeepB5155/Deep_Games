import type { GameMode, PlayerColor } from './types.js';

export interface GridCoord {
  row: number; // 0..14
  col: number; // 0..14
}

export const ALL_COLORS: PlayerColor[] = ['red', 'green', 'yellow', 'blue'];

export const MODE_COLORS: Record<GameMode, PlayerColor[]> = {
  '2P': ['red', 'yellow'], // Opposite corners
  '4P': ['red', 'green', 'yellow', 'blue'],
};

export const START_OFFSET: Record<PlayerColor, number> = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39,
};

/**
 * 52-square clockwise outer track (0..51) on a 15x15 grid.
 * Index 0 is Red's start square at (6, 1).
 */
export const OUTER_TRACK: GridCoord[] = [
  // Red arm -> up
  { row: 6, col: 1 }, // 0: Red Start (Safe)
  { row: 6, col: 2 }, // 1
  { row: 6, col: 3 }, // 2
  { row: 6, col: 4 }, // 3
  { row: 6, col: 5 }, // 4
  // Top arm left column up
  { row: 5, col: 6 }, // 5
  { row: 4, col: 6 }, // 6
  { row: 3, col: 6 }, // 7
  { row: 2, col: 6 }, // 8: Star Safe
  { row: 1, col: 6 }, // 9
  { row: 0, col: 6 }, // 10
  // Top turn
  { row: 0, col: 7 }, // 11
  { row: 0, col: 8 }, // 12
  // Top arm right column down
  { row: 1, col: 8 }, // 13: Green Start (Safe)
  { row: 2, col: 8 }, // 14
  { row: 3, col: 8 }, // 15
  { row: 4, col: 8 }, // 16
  { row: 5, col: 8 }, // 17
  // Right arm top row right
  { row: 6, col: 9 }, // 18
  { row: 6, col: 10 }, // 19
  { row: 6, col: 11 }, // 20
  { row: 6, col: 12 }, // 21: Star Safe
  { row: 6, col: 13 }, // 22
  { row: 6, col: 14 }, // 23
  // Right turn
  { row: 7, col: 14 }, // 24
  { row: 8, col: 14 }, // 25
  // Right arm bottom row left
  { row: 8, col: 13 }, // 26: Yellow Start (Safe)
  { row: 8, col: 12 }, // 27
  { row: 8, col: 11 }, // 28
  { row: 8, col: 10 }, // 29
  { row: 8, col: 9 }, // 30
  // Bottom arm right column down
  { row: 9, col: 8 }, // 31
  { row: 10, col: 8 }, // 32
  { row: 11, col: 8 }, // 33
  { row: 12, col: 8 }, // 34: Star Safe
  { row: 13, col: 8 }, // 35
  { row: 14, col: 8 }, // 36
  // Bottom turn
  { row: 14, col: 7 }, // 37
  { row: 14, col: 6 }, // 38
  // Bottom arm left column up
  { row: 13, col: 6 }, // 39: Blue Start (Safe)
  { row: 12, col: 6 }, // 40
  { row: 11, col: 6 }, // 41
  { row: 10, col: 6 }, // 42
  { row: 9, col: 6 }, // 43
  // Left arm bottom row left
  { row: 8, col: 5 }, // 44
  { row: 8, col: 4 }, // 45
  { row: 8, col: 3 }, // 46
  { row: 8, col: 2 }, // 47: Star Safe
  { row: 8, col: 1 }, // 48
  { row: 8, col: 0 }, // 49
  // Left turn
  { row: 7, col: 0 }, // 50
  { row: 6, col: 0 }, // 51
];

export const START_TRACK_INDICES = new Set<number>([0, 13, 26, 39]);
export const STAR_TRACK_INDICES = new Set<number>([8, 21, 34, 47]);
export const SAFE_TRACK_INDICES = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);

/**
 * Private 5-cell home stretch (progress 51..55) + center finish spot (progress 56)
 */
export const HOME_COLUMNS: Record<PlayerColor, GridCoord[]> = {
  red: [
    { row: 7, col: 1 },
    { row: 7, col: 2 },
    { row: 7, col: 3 },
    { row: 7, col: 4 },
    { row: 7, col: 5 },
    { row: 7, col: 6.2 }, // Center triangle pocket (progress 56)
  ],
  green: [
    { row: 1, col: 7 },
    { row: 2, col: 7 },
    { row: 3, col: 7 },
    { row: 4, col: 7 },
    { row: 5, col: 7 },
    { row: 6.2, col: 7 },
  ],
  yellow: [
    { row: 7, col: 13 },
    { row: 7, col: 12 },
    { row: 7, col: 11 },
    { row: 7, col: 10 },
    { row: 7, col: 9 },
    { row: 7, col: 7.8 },
  ],
  blue: [
    { row: 13, col: 7 },
    { row: 12, col: 7 },
    { row: 11, col: 7 },
    { row: 10, col: 7 },
    { row: 9, col: 7 },
    { row: 7.8, col: 7 },
  ],
};

/**
 * Yard slot coordinates (row, col centers in 0..14 grid units) for tokens at progress = -1
 */
export const YARD_SPOTS: Record<PlayerColor, GridCoord[]> = {
  red: [
    { row: 1.75, col: 1.75 },
    { row: 1.75, col: 3.25 },
    { row: 3.25, col: 1.75 },
    { row: 3.25, col: 3.25 },
  ],
  green: [
    { row: 1.75, col: 10.75 },
    { row: 1.75, col: 12.25 },
    { row: 3.25, col: 10.75 },
    { row: 3.25, col: 12.25 },
  ],
  yellow: [
    { row: 10.75, col: 10.75 },
    { row: 10.75, col: 12.25 },
    { row: 12.25, col: 10.75 },
    { row: 12.25, col: 12.25 },
  ],
  blue: [
    { row: 10.75, col: 1.75 },
    { row: 10.75, col: 3.25 },
    { row: 12.25, col: 1.75 },
    { row: 12.25, col: 3.25 },
  ],
};

export function getGlobalTrackIndex(color: PlayerColor, progress: number): number | null {
  if (progress < 0 || progress > 50) return null;
  return (START_OFFSET[color] + progress) % 52;
}

export function getTokenCoord(color: PlayerColor, tokenId: number, progress: number): GridCoord {
  if (progress < 0) {
    return YARD_SPOTS[color][tokenId % 4];
  }
  if (progress <= 50) {
    const idx = (START_OFFSET[color] + progress) % 52;
    return OUTER_TRACK[idx];
  }
  const homeIdx = Math.min(progress - 51, 5);
  return HOME_COLUMNS[color][homeIdx];
}

export const COLOR_PALETTE: Record<
  PlayerColor,
  { name: string; hex: string; darkHex: string; lightHex: string; ringClass: string }
> = {
  red: {
    name: 'Red',
    hex: '#ef4444',
    darkHex: '#b91c1c',
    lightHex: '#fee2e2',
    ringClass: 'ring-red-500',
  },
  green: {
    name: 'Green',
    hex: '#22c55e',
    darkHex: '#15803d',
    lightHex: '#dcfce7',
    ringClass: 'ring-green-500',
  },
  yellow: {
    name: 'Yellow',
    hex: '#eab308',
    darkHex: '#a16207',
    lightHex: '#fef9c3',
    ringClass: 'ring-yellow-500',
  },
  blue: {
    name: 'Blue',
    hex: '#3b82f6',
    darkHex: '#1d4ed8',
    lightHex: '#dbeafe',
    ringClass: 'ring-blue-500',
  },
};
