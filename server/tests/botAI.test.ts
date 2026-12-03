import { describe, expect, it } from 'vitest';
import { chooseBestBotToken } from '../src/botAI.js';
import {
  createInitialGameState,
  createInitialTokens,
  startGame,
} from '../src/ludoEngine.js';
import type { PlayerState } from '@ludo/shared';

function makePlayer(id: string, color: PlayerState['color'], isBot = false): PlayerState {
  return {
    id,
    sessionId: id,
    name: color,
    color,
    isHost: color === 'red',
    isBot,
    isConnected: true,
    missedTurns: 0,
    finishedRank: null,
    tokens: createInitialTokens(color, 'classic'),
  };
}

describe('Bot AI Difficulty', () => {
  it('hard bot avoids stepping in front of an opponent when a safe move exists', () => {
    const p1 = makePlayer('p1', 'red', true);
    const p2 = makePlayer('p2', 'yellow', false);
    const state = createInitialGameState('BOT01', '2P', 'classic', [p1, p2], {
      botDifficulty: 'hard',
    });
    startGame(state);

    // Yellow has a token at progress 0 -> global 26.
    state.players[1].tokens[0].progress = 0;

    // Red token 0 at progress 26 -> rolling 2 puts it at 28 (2 steps in front of Yellow at 26 -> threatened!)
    // Red token 1 at progress 6 -> rolling 2 puts it at 8 (Star safe square!)
    state.players[0].tokens[0].progress = 26;
    state.players[0].tokens[1].progress = 6;

    const chosen = chooseBestBotToken(state, state.players[0], 2, [0, 1], 'hard');
    expect(chosen).toBe(1);
  });

  it('medium/hard bot prioritizes capture above regular moves', () => {
    const p1 = makePlayer('p1', 'red', true);
    const p2 = makePlayer('p2', 'yellow', false);
    const state = createInitialGameState('BOT02', '2P', 'classic', [p1, p2], {
      botDifficulty: 'medium',
    });
    startGame(state);

    state.players[1].tokens[0].progress = 2; // global 28
    state.players[0].tokens[0].progress = 25; // +3 = global 28 (capture!)
    state.players[0].tokens[1].progress = 40;

    const chosen = chooseBestBotToken(state, state.players[0], 3, [0, 1], 'medium');
    expect(chosen).toBe(0);
  });

  it('easy bot always returns a valid token ID', () => {
    const p1 = makePlayer('p1', 'red', true);
    const p2 = makePlayer('p2', 'yellow', false);
    const state = createInitialGameState('BOT03', '2P', 'classic', [p1, p2], {
      botDifficulty: 'easy',
    });
    startGame(state);

    const chosen = chooseBestBotToken(state, state.players[0], 6, [1, 3], 'easy', () => 0.8);
    expect([1, 3]).toContain(chosen);
  });
});
