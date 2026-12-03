import { describe, expect, it } from 'vitest';
import {
  advanceTurnOnTimeout,
  applyDiceRoll,
  applyTokenMove,
  createDiceShoe,
  createInitialGameState,
  createInitialTokens,
  drawFromDiceShoe,
  startGame,
} from '../src/ludoEngine.js';
import type { PlayerState } from '@ludo/shared';

function makePlayer(id: string, color: PlayerState['color'], isHost = false): PlayerState {
  return {
    id,
    sessionId: id,
    name: color.toUpperCase(),
    color,
    isHost,
    isBot: false,
    isConnected: true,
    missedTurns: 0,
    finishedRank: null,
    tokens: createInitialTokens(color, 'classic'),
  };
}

describe('Ludo Engine', () => {
  it('sets up 2P quick mode with 1 deployed token and 1 yard token', () => {
    const p1 = makePlayer('p1', 'red', true);
    const p2 = makePlayer('p2', 'yellow');
    const state = createInitialGameState('ABC123', '2P', 'quick', [p1, p2]);
    startGame(state);

    expect(state.phase).toBe('playing');
    expect(state.currentTurnColor).toBe('red');
    expect(state.players[0].tokens).toHaveLength(2);
    expect(state.players[0].tokens[0].progress).toBe(0);
    expect(state.players[0].tokens[1].progress).toBe(-1);
  });

  it('requires a 6 to unlock from yard and passes turn if no legal moves', () => {
    const p1 = makePlayer('p1', 'red', true);
    const p2 = makePlayer('p2', 'yellow');
    const state = createInitialGameState('ROOM01', '2P', 'classic', [p1, p2]);
    startGame(state);

    const roll = applyDiceRoll(state, 4);
    expect(roll.autoPassNoMoves).toBe(true);
    expect(roll.validTokenIds).toEqual([]);
    expect(state.currentTurnColor).toBe('yellow');

    const rollSix = applyDiceRoll(state, 6);
    expect(rollSix.autoPassNoMoves).toBe(false);
    expect(rollSix.validTokenIds).toEqual([0, 1, 2, 3]);

    const move = applyTokenMove(state, 0);
    expect(move.toProgress).toBe(0);
    expect(move.bonusRoll).toBe(true);
    expect(state.currentTurnColor).toBe('yellow');
  });

  it('forfeits turn on three consecutive sixes in random mode', () => {
    const p1 = makePlayer('p1', 'red', true);
    const p2 = makePlayer('p2', 'yellow');
    const state = createInitialGameState('ROOM02', '2P', 'classic', [p1, p2], {
      diceMode: 'random',
    });
    startGame(state);

    applyDiceRoll(state, 6);
    applyTokenMove(state, 0);
    expect(state.consecutiveSixes).toBe(1);

    applyDiceRoll(state, 6);
    applyTokenMove(state, 0);
    expect(state.consecutiveSixes).toBe(2);

    const third = applyDiceRoll(state, 6);
    expect(third.threeSixesForfeit).toBe(true);
    expect(state.currentTurnColor).toBe('yellow');
    expect(state.consecutiveSixes).toBe(0);
  });

  it('caps bonus rolls at two sixes in fair_shoe mode and preserves 3x1..6 distribution', () => {
    const shoe = createDiceShoe();
    expect(shoe).toHaveLength(18);
    const counts = new Map<number, number>();
    for (let i = 0; i < 18; i++) {
      const f = drawFromDiceShoe(shoe, 0);
      counts.set(f, (counts.get(f) ?? 0) + 1);
    }
    for (let face = 1; face <= 6; face++) {
      expect(counts.get(face)).toBe(3);
    }

    // Never deals a 3rd six when consecutiveSixes === 2
    const riggedShoe = [2, 6];
    expect(drawFromDiceShoe(riggedShoe, 2)).toBe(2);

    const p1 = makePlayer('p1', 'red', true);
    const p2 = makePlayer('p2', 'yellow');
    const state = createInitialGameState('SHOE01', '2P', 'classic', [p1, p2], {
      diceMode: 'fair_shoe',
    });
    startGame(state);

    applyDiceRoll(state, 6);
    const m1 = applyTokenMove(state, 0);
    expect(m1.bonusRoll).toBe(true);

    applyDiceRoll(state, 6);
    const m2 = applyTokenMove(state, 0);
    expect(m2.bonusRoll).toBe(false);
    expect(state.currentTurnColor).toBe('yellow');
  });

  it('keeps turnDeadline null when turnDurationMs is 0 (Timer Off)', () => {
    const p1 = makePlayer('p1', 'red', true);
    const p2 = makePlayer('p2', 'yellow');
    const state = createInitialGameState('NOTIMER', '2P', 'quick', [p1, p2], {
      turnDurationMs: 0,
    });
    startGame(state);

    expect(state.turnDeadline).toBeNull();
    applyDiceRoll(state, 2);
    expect(state.turnDeadline).toBeNull();
  });

  it('captures opponent on non-safe tile and grants bonus roll', () => {
    const p1 = makePlayer('p1', 'red', true);
    const p2 = makePlayer('p2', 'yellow');
    const state = createInitialGameState('ROOM03', '2P', 'classic', [p1, p2]);
    startGame(state);

    state.players[1].tokens[0].progress = 2;
    state.players[0].tokens[0].progress = 25;

    applyDiceRoll(state, 3);
    const move = applyTokenMove(state, 0);

    expect(move.captured).toEqual([{ color: 'yellow', tokenId: 0 }]);
    expect(state.players[1].tokens[0].progress).toBe(-1);
    expect(move.bonusRoll).toBe(true);
    expect(state.currentTurnColor).toBe('red');
  });

  it('does not capture on safe star squares', () => {
    const p1 = makePlayer('p1', 'red', true);
    const p2 = makePlayer('p2', 'yellow');
    const state = createInitialGameState('ROOM04', '2P', 'classic', [p1, p2]);
    startGame(state);

    state.players[1].tokens[0].progress = 34;
    state.players[0].tokens[0].progress = 5;

    applyDiceRoll(state, 3);
    const move = applyTokenMove(state, 0);

    expect(move.captured).toEqual([]);
    expect(state.players[1].tokens[0].progress).toBe(34);
    expect(move.bonusRoll).toBe(false);
    expect(state.currentTurnColor).toBe('yellow');
  });

  it('requires exact roll to enter home and completes 2P game when 1 player finishes', () => {
    const p1 = makePlayer('p1', 'red', true);
    const p2 = makePlayer('p2', 'yellow');
    const state = createInitialGameState('ROOM05', '2P', 'quick', [p1, p2]);
    startGame(state);

    state.players[0].tokens[0].progress = 56;
    state.players[0].tokens[1].progress = 54;

    const badRoll = applyDiceRoll(state, 4);
    expect(badRoll.autoPassNoMoves).toBe(true);

    state.players[1].tokens[0].progress = 10;
    applyDiceRoll(state, 1);
    applyTokenMove(state, 0);

    applyDiceRoll(state, 2);
    const winMove = applyTokenMove(state, 1);
    expect(winMove.reachedHome).toBe(true);
    expect(state.phase).toBe('finished');
    expect(state.winnerOrder).toEqual(['red', 'yellow']);
    expect(state.players[0].finishedRank).toBe(1);
    expect(state.players[1].finishedRank).toBe(2);
  });

  it('hands over control to bot after 3 missed turns', () => {
    const p1 = makePlayer('p1', 'red', true);
    const p2 = makePlayer('p2', 'yellow');
    const state = createInitialGameState('ROOM06', '2P', 'classic', [p1, p2]);
    startGame(state);

    expect(advanceTurnOnTimeout(state).botTakeover).toBe(false);
    advanceTurnOnTimeout(state);
    expect(advanceTurnOnTimeout(state).botTakeover).toBe(false);
    advanceTurnOnTimeout(state);
    const third = advanceTurnOnTimeout(state);
    expect(third.botTakeover).toBe(true);
    expect(state.players[0].isBot).toBe(true);
  });
});
