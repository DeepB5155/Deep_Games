import { describe, expect, it } from 'vitest';
import { getIstoTokenCoord, type PlayerColor } from '@ludo/shared';
import {
  getHudSeats,
  getIstoRotationSteps,
  getLudoRotationSteps,
  rotateArrowGlyph,
  rotateCoord,
  rotateSvgBox,
} from '../../client/src/lib/perspective.js';

describe('Bottom-Left Perspective Rotation Helpers', () => {
  it('places the active player color at Bottom-Left HUD and 2P opponent diagonally at Top-Right', () => {
    const opposites: Record<PlayerColor, PlayerColor> = {
      red: 'yellow',
      yellow: 'red',
      green: 'blue',
      blue: 'green',
    };

    for (const color of ['red', 'green', 'yellow', 'blue'] as PlayerColor[]) {
      const seats = getHudSeats(color);
      expect(seats.bottom[0]).toBe(color);
      expect(seats.top[1]).toBe(opposites[color]);
    }
  });

  it('rotates every Ludo yard box to Bottom-Left (x=0, y=9) from its perspective', () => {
    const yardBoxes: Record<PlayerColor, { x: number; y: number }> = {
      red: { x: 0, y: 0 },
      green: { x: 9, y: 0 },
      yellow: { x: 9, y: 9 },
      blue: { x: 0, y: 9 },
    };

    for (const color of ['red', 'green', 'yellow', 'blue'] as PlayerColor[]) {
      const steps = getLudoRotationSteps(color);
      const box = yardBoxes[color];
      expect(rotateSvgBox(box.x, box.y, 6, 6, 15, steps)).toEqual({ x: 0, y: 9 });
    }
  });

  it('rotates every Isto X start house to Bottom (4, 2) from its perspective', () => {
    for (const color of ['red', 'green', 'yellow', 'blue'] as PlayerColor[]) {
      const steps = getIstoRotationSteps(color);
      const home = getIstoTokenCoord(color, 0);
      expect(rotateCoord(home, 5, steps)).toEqual({ row: 4, col: 2 });
    }
  });

  it('rotates arrow glyphs cleanly in 90-degree clockwise steps', () => {
    expect(rotateArrowGlyph('→', 0)).toBe('→');
    expect(rotateArrowGlyph('→', 1)).toBe('↓');
    expect(rotateArrowGlyph('→', 2)).toBe('←');
    expect(rotateArrowGlyph('→', 3)).toBe('↑');
  });
});
