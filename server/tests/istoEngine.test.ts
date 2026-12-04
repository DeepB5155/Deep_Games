import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import {
  ISTO_FINISH_PROGRESS,
  applyDiceRoll,
  applyTokenMove,
  chooseBestBotMove,
  chooseBestBotToken,
  createInitialGameState,
  createInitialTokens,
  createIstoShoe,
  drawFromIstoShoe,
  getIstoTokenCoord,
  selectIstoRoll,
  startGame,
  type GameState,
  type PlayerState,
} from '@ludo/shared';
import { RoomManager } from '../src/roomManager.js';

function makeIstoPlayer(id: string, color: PlayerState['color'], isHost = false): PlayerState {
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
    hasCaptured: false,
    tokens: createInitialTokens(color, 'classic', 'isto'),
  };
}

class FakeSocket extends EventEmitter {
  joinedRooms = new Set<string>();
  constructor(public id: string) {
    super();
  }
  join(room: string) {
    this.joinedRooms.add(room);
  }
  leave(room: string) {
    this.joinedRooms.delete(room);
  }
  trigger(event: string, ...args: unknown[]) {
    return super.emit(event, ...args);
  }
}

describe('Isto Engine & Room Support', () => {
  it('starts all 4 tokens on player X safe house (progress 0) and tracks 5x5 geometry', () => {
    const p1 = makeIstoPlayer('p1', 'red', true);
    const p2 = makeIstoPlayer('p2', 'yellow');
    const state = createInitialGameState('ISTO01', '2P', 'classic', [p1, p2], {
      gameType: 'isto',
    });
    startGame(state);

    expect(state.gameType).toBe('isto');
    expect(state.players[0].tokens.every((t) => t.progress === 0)).toBe(true);
    expect(state.players[0].hasCaptured).toBe(false);

    // Red starts at (4, 2), turns CW into inner (3, 1) at progress 16, finishes at center (2, 2)
    expect(getIstoTokenCoord('red', 0)).toEqual({ row: 4, col: 2 });
    expect(getIstoTokenCoord('red', 15)).toEqual({ row: 4, col: 1 });
    expect(getIstoTokenCoord('red', 16)).toEqual({ row: 3, col: 1 });
    expect(getIstoTokenCoord('red', 23)).toEqual({ row: 3, col: 2 });

    // Yellow starts opposite at (0, 2)
    expect(getIstoTokenCoord('yellow', 0)).toEqual({ row: 0, col: 2 });
    expect(getIstoTokenCoord('yellow', 16)).toEqual({ row: 1, col: 3 });
    expect(getIstoTokenCoord('yellow', 23)).toEqual({ row: 1, col: 2 });
  });

  it('preserves 4-cowrie binomial distribution in Isto shoe and rejects invalid throws like 5 or 6', () => {
    const shoe = createIstoShoe();
    expect(shoe).toHaveLength(16);
    const counts = new Map<number, number>();
    for (let i = 0; i < 16; i++) {
      const val = drawFromIstoShoe(shoe, 0);
      counts.set(val, (counts.get(val) ?? 0) + 1);
    }
    expect(counts.get(1)).toBe(4);
    expect(counts.get(2)).toBe(6);
    expect(counts.get(3)).toBe(4);
    expect(counts.get(4)).toBe(1);
    expect(counts.get(8)).toBe(1);

    // Caps 3rd consecutive bonus (4 or 8) in fair_shoe
    expect(drawFromIstoShoe([2, 8], 2)).toBe(2);

    const p1 = makeIstoPlayer('p1', 'red', true);
    const p2 = makeIstoPlayer('p2', 'yellow');
    const state = createInitialGameState('ISTO02', '2P', 'classic', [p1, p2], {
      gameType: 'isto',
    });
    startGame(state);

    expect(() => applyDiceRoll(state, 5)).toThrow();
    expect(() => applyDiceRoll(state, 6)).toThrow();

    const roll8 = applyDiceRoll(state, 8);
    expect(roll8.value).toBe(8);
    expect(roll8.validTokenIds).toEqual([0, 1, 2, 3]);
  });

  it('blocks inner ring entry before capture, unlocks on capture, and grants bonus roll on 4/8/capture', () => {
    const p1 = makeIstoPlayer('p1', 'red', true);
    const p2 = makeIstoPlayer('p2', 'yellow');
    const state = createInitialGameState('ISTO03', '2P', 'classic', [p1, p2], {
      gameType: 'isto',
      diceMode: 'random',
    });
    startGame(state);

    // Red token 0 sits at progress 14 (before entry turn), tokens 1..3 at progress 0
    state.players[0].tokens[0].progress = 14;
    // Yellow token 0 sits at Yellow's progress 11 -> outerIdx (8+11)%16 = 3 = Red's progress 3
    state.players[1].tokens[0].progress = 11;

    // Without capture, token 0 CAN move past 15 — it wraps around the outer loop (second round) instead of entering inner ring!
    const roll3 = applyDiceRoll(state, 3);
    expect(roll3.validTokenIds).toEqual([0, 1, 2, 3]);

    // Move Red token 0 from 14 -> +3 wraps to (14+3)%16 = 1 with outer hop path [15, 0, 1]
    const wrapMove = applyTokenMove(state, 0);
    expect(wrapMove.toProgress).toBe(1);
    expect(wrapMove.pathProgresses).toEqual([15, 0, 1]);
    expect(state.players[0].hasCaptured).toBe(false);

    // Move Red token 1 from 0 -> 3 on Red's next turn, capturing Yellow token 0 and unlocking inner ring
    state.currentTurnColor = 'red';
    state.hasRolled = false;
    state.pendingRolls = [];
    state.rollsLeft = 1;
    applyDiceRoll(state, 3);
    const moveCap = applyTokenMove(state, 1);
    expect(moveCap.captured).toEqual([{ color: 'yellow', tokenId: 0 }]);
    expect(state.players[1].tokens[0].progress).toBe(0); // Back to Yellow's X house
    expect(state.players[0].hasCaptured).toBe(true);
    expect(moveCap.bonusRoll).toBe(true);
    expect(state.currentTurnColor).toBe('red');

    // Now Red token 2 at 15 CAN enter the inner ring (`15 -> 17`)!
    state.players[0].tokens[2].progress = 15;
    const roll2 = applyDiceRoll(state, 2);
    expect(roll2.validTokenIds).toContain(2);
    const moveInner = applyTokenMove(state, 2);
    expect(moveInner.toProgress).toBe(17);
  });

  it('keeps X houses safe and allows captures inside inner ring', () => {
    const p1 = makeIstoPlayer('p1', 'red', true);
    const p2 = makeIstoPlayer('p2', 'yellow');
    const state = createInitialGameState('ISTO04', '2P', 'quick', [p1, p2], {
      gameType: 'isto',
    });
    startGame(state);

    // Move Red token 0 onto Yellow's X house (progress 8 -> outerIdx 8 = Yellow's start 0)
    state.players[0].tokens[0].progress = 5;
    state.players[1].tokens[0].progress = 0; // On Yellow's safe X square
    applyDiceRoll(state, 3);
    const safeLand = applyTokenMove(state, 0);
    expect(safeLand.captured).toEqual([]);
    expect(state.players[1].tokens[0].progress).toBe(0);

    // Inner ring captures work: Red unlocked at 16 (inner 0) vs Yellow at 20 (inner 0)
    state.players[0].hasCaptured = true;
    state.players[1].hasCaptured = true;
    state.players[0].tokens[0].progress = 15;
    state.players[1].tokens[0].progress = 20;
    state.currentTurnColor = 'red';
    state.hasRolled = false;

    applyDiceRoll(state, 1);
    const innerCap = applyTokenMove(state, 0);
    expect(innerCap.toProgress).toBe(16);
    expect(innerCap.captured).toEqual([{ color: 'yellow', tokenId: 0 }]);
    expect(state.players[1].tokens[0].progress).toBe(0);
  });

  it('auto-unlocks inner ring if no opponent remains on the outer track (prevents deadlock)', () => {
    const p1 = makeIstoPlayer('p1', 'red', true);
    const p2 = makeIstoPlayer('p2', 'yellow');
    const state = createInitialGameState('ISTO05', '2P', 'quick', [p1, p2], {
      gameType: 'isto',
    });
    startGame(state);

    // Yellow has captured and moved both tokens into inner ring (>= 16); Red still has 0 captures
    state.players[1].hasCaptured = true;
    state.players[1].tokens[0].progress = 18;
    state.players[1].tokens[1].progress = 20;
    state.players[0].tokens[0].progress = 15;
    state.players[0].tokens[1].progress = 15;

    const roll = applyDiceRoll(state, 4);
    expect(state.players[0].hasCaptured).toBe(true);
    expect(roll.validTokenIds).toEqual([0, 1]);

    // Reach Center Home (progress 24)
    state.hasRolled = false;
    state.players[0].tokens[0].progress = 20;
    applyDiceRoll(state, 4);
    const finishOne = applyTokenMove(state, 0);
    expect(finishOne.toProgress).toBe(ISTO_FINISH_PROGRESS);
    expect(finishOne.reachedHome).toBe(true);
    expect(finishOne.bonusRoll).toBe(true);

    // Hard bot prioritizes capture when still locked
    state.players[0].hasCaptured = false;
    state.players[0].tokens[0].progress = 2;
    state.players[0].tokens[1].progress = 7;
    state.players[1].tokens[0].progress = 12; // outerIdx 4 (safe), pick non-safe:
    state.players[1].tokens[0].progress = 13; // Yellow 13 -> outerIdx 5 = Red progress 5
    const botPick = chooseBestBotToken(state, state.players[0], 3, [0, 1], 'hard');
    expect(botPick).toBe(0);
  });

  it('supports creating and switching to Isto in RoomManager', () => {
    const io = {
      to() {
        return { emit() {} };
      },
    } as unknown as ConstructorParameters<typeof RoomManager>[0];
    const manager = new RoomManager(io);
    const host = new FakeSocket('sock-isto');
    manager.registerSocket(host as unknown as Parameters<RoomManager['registerSocket']>[0]);

    let res: { ok: true; roomCode: string; gameState: GameState } | null = null;
    host.trigger(
      'create_room',
      {
        name: 'Deep',
        sessionId: 'sess-isto',
        gameType: 'isto',
        mode: '2P',
        variant: 'classic',
      },
      (r: typeof res) => {
        res = r;
      }
    );

    expect(res?.ok).toBe(true);
    expect(res?.gameState.gameType).toBe('isto');
    expect(res?.gameState.players[0].tokens.every((t) => t.progress === 0)).toBe(true);

    // Host can switch to ludo in lobby before starting
    host.trigger('update_settings', { gameType: 'ludo' });
    expect(res?.gameState.gameType).toBe('ludo');
    expect(res?.gameState.players[0].tokens.every((t) => t.progress === -1)).toBe(true);
  });

  it('banks consecutive bonus throws (4 -> 8 -> 2) and lets player choose which throw to move first', () => {
    const p1 = makeIstoPlayer('p1', 'red', true);
    const p2 = makeIstoPlayer('p2', 'yellow');
    const state = createInitialGameState('BANK01', '2P', 'classic', [p1, p2], {
      gameType: 'isto',
      diceMode: 'fair_shoe',
    });
    startGame(state);

    // Yellow sits at progress 10 -> outerIdx (8+10)%16 = 2 (same as Red progress 2)
    state.players[1].tokens[0].progress = 10;
    // Red token 1 waits at 15 (cannot enter inner until capture!)
    state.players[0].tokens[1].progress = 15;

    // Throw 4 -> throw again 8 -> throw again 2 (in fair_shoe!)
    applyDiceRoll(state, 4);
    expect(state.pendingRolls).toEqual([4]);
    expect(state.rollsLeft).toBe(1);

    applyDiceRoll(state, 8);
    expect(state.pendingRolls).toEqual([4, 8]);
    expect(state.rollsLeft).toBe(1);

    applyDiceRoll(state, 2);
    expect(state.pendingRolls).toEqual([4, 8, 2]);
    expect(state.rollsLeft).toBe(0);

    // Bot & human choice check: chooseBestBotMove prefers using '2' (index 2) first to capture Yellow!
    const botBest = chooseBestBotMove(state, state.players[0], 'medium');
    expect(botBest).toEqual({ rollIndex: 2, tokenId: 0 });

    // Player selects throw index 2 ('2') first instead of '4' or '8'
    expect(selectIstoRoll(state, 2)).toBe(true);
    expect(state.diceValue).toBe(2);

    // Move Red token 0 by 2 -> captures Yellow at outerIdx 2, unlocks inner ring, and earns 1 bonus throw!
    const capMove = applyTokenMove(state, 0, Date.now(), 2);
    expect(capMove.captured).toEqual([{ color: 'yellow', tokenId: 0 }]);
    expect(state.players[0].hasCaptured).toBe(true);
    expect(state.pendingRolls).toEqual([4, 8]);
    expect(state.rollsLeft).toBe(1); // Bonus throw from capture
    expect(state.currentTurnColor).toBe('red');

    // Now player spends '8' (index 1) on unlocked token 1 (15 -> 23)!
    selectIstoRoll(state, 1);
    const moveEight = applyTokenMove(state, 1, Date.now(), 1);
    expect(moveEight.toProgress).toBe(23);
    expect(state.pendingRolls).toEqual([4]);
    // Still has 1 throw left from capture (not double-counted from '8')
    expect(state.rollsLeft).toBe(1);

    // Move token 0 by remaining '4' (index 0): 2 -> 6
    const moveFour = applyTokenMove(state, 0, Date.now(), 0);
    expect(moveFour.toProgress).toBe(6);
    expect(state.pendingRolls).toEqual([]);
    expect(state.rollsLeft).toBe(1); // Can still throw the earned capture bonus roll!

    // Finish turn cleanly with a regular 1 throw on token 0 (6 -> 7)
    applyDiceRoll(state, 1);
    const endTurn = applyTokenMove(state, 0);
    expect(endTurn.bonusRoll).toBe(false);
    expect(state.currentTurnColor).toBe('yellow');
    expect(state.pendingRolls).toEqual([]);
    expect(state.rollsLeft).toBe(1);
  });

  it('protects same-color pairs (2+ kukdi) from capture and leaves single remaining kukdi cuttable if split', () => {
    const p1 = makeIstoPlayer('p1', 'red', true);
    const p2 = makeIstoPlayer('p2', 'green');
    const p3 = makeIstoPlayer('p3', 'yellow');
    const state = createInitialGameState('PAIR01', '3P', 'classic', [p1, p2, p3], {
      gameType: 'isto',
      diceMode: 'random',
    });
    startGame(state);

    // Yellow places a pair (2 tokens) on outerIdx 3 (Red progress 3; Yellow progress 11)
    state.players[2].tokens[0].progress = 11;
    state.players[2].tokens[1].progress = 11;
    state.players[0].tokens[0].progress = 1;

    // Red lands on outerIdx 3 -> Yellow's pair is safe, Red shares without capturing or unlocking
    applyDiceRoll(state, 2);
    const shareMove = applyTokenMove(state, 0);
    expect(shareMove.toProgress).toBe(3);
    expect(shareMove.captured).toEqual([]);
    expect(shareMove.bonusRoll).toBe(false);
    expect(state.players[0].hasCaptured).toBe(false);
    expect(state.players[2].tokens[0].progress).toBe(11);
    expect(state.players[2].tokens[1].progress).toBe(11);

    // Skip Green directly to Yellow's turn: BOTH paired Yellow tokens (0 and 1) stay valid to move!
    state.currentTurnColor = 'yellow';
    state.hasRolled = false;
    state.pendingRolls = [];
    state.rollsLeft = 1;
    const yellowRoll = applyDiceRoll(state, 2);
    expect(yellowRoll.validTokenIds).toContain(0);
    expect(yellowRoll.validTokenIds).toContain(1);
    const splitMove = applyTokenMove(state, 0);
    expect(splitMove.toProgress).toBe(13);
    expect(splitMove.captured).toEqual([]);
    // Both remaining single tokens stay untouched when Yellow leaves
    expect(state.players[0].tokens[0].progress).toBe(3);
    expect(state.players[2].tokens[1].progress).toBe(11);

    // Now Green lands on outerIdx 3 (Green outerOffset=12: progress 7 => (12+7)%16 = 3)
    state.currentTurnColor = 'green';
    state.hasRolled = false;
    state.pendingRolls = [];
    state.rollsLeft = 1;
    state.players[1].tokens[0].progress = 5;
    applyDiceRoll(state, 2);
    const cutSingles = applyTokenMove(state, 0);
    expect(cutSingles.captured).toEqual([
      { color: 'red', tokenId: 0 },
      { color: 'yellow', tokenId: 1 },
    ]);
    expect(state.players[0].tokens[0].progress).toBe(0);
    expect(state.players[2].tokens[1].progress).toBe(0);

    // Inner ring pair is also safe; bot picks single capture (token 1 -> outerIdx 13) over Yellow's inner pair (token 0 -> 16)
    state.players[0].hasCaptured = true;
    state.players[2].hasCaptured = true;
    state.players[2].tokens[0].progress = 20; // innerIdx 0
    state.players[2].tokens[1].progress = 20; // innerIdx 0 (safe pair)
    state.players[1].tokens[0].progress = 1; // Green 1 -> outerIdx (12+1)%16 = 13 (single)
    state.players[0].tokens[0].progress = 14; // +2 -> 16 (lands on Yellow's inner safe pair)
    state.players[0].tokens[1].progress = 11; // +2 -> 13 (cuts Green single at outerIdx 13)

    expect(chooseBestBotToken(state, state.players[0], 2, [0, 1], 'hard')).toBe(1);
  });
});
