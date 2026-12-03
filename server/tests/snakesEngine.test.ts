import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SNAKES_FINISH_PROGRESS,
  SNAKES_LADDERS,
  SNAKES_SERPENTS,
  applyDiceRoll,
  applyTokenMove,
  createInitialGameState,
  createInitialTokens,
  getSnakesCoord,
  startGame,
  type GameState,
  type PlayerState,
} from '@ludo/shared';
import { RoomManager } from '../src/roomManager.js';

function makeSnakesPlayer(id: string, color: PlayerState['color'], isHost = false): PlayerState {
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
    tokens: createInitialTokens(color, 'classic', 'snakes'),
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

describe('Snakes & Ladders Engine & Room Support', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('uses Boustrophedon 1..100 grid with unique ladder/snake endpoints and 1 token per player at square 1', () => {
    expect(getSnakesCoord(1)).toEqual({ row: 9, col: 0 });
    expect(getSnakesCoord(10)).toEqual({ row: 9, col: 9 });
    expect(getSnakesCoord(11)).toEqual({ row: 8, col: 9 });
    expect(getSnakesCoord(20)).toEqual({ row: 8, col: 0 });
    expect(getSnakesCoord(100)).toEqual({ row: 0, col: 0 });

    const endpoints = new Set<number>();
    for (const l of SNAKES_LADDERS) {
      expect(l.from).toBeLessThan(l.to);
      endpoints.add(l.from);
      endpoints.add(l.to);
    }
    for (const s of SNAKES_SERPENTS) {
      expect(s.from).toBeGreaterThan(s.to);
      endpoints.add(s.from);
      endpoints.add(s.to);
    }
    expect(endpoints.size).toBe((SNAKES_LADDERS.length + SNAKES_SERPENTS.length) * 2);

    const p1 = makeSnakesPlayer('p1', 'red', true);
    const p2 = makeSnakesPlayer('p2', 'yellow');
    const state = createInitialGameState('SNK001', '2P', 'classic', [p1, p2], {
      gameType: 'snakes',
    });
    startGame(state);

    expect(state.gameType).toBe('snakes');
    expect(state.players[0].tokens).toHaveLength(1);
    expect(state.players[0].tokens[0].progress).toBe(1);
  });

  it('climbs ladders for a bonus roll and slides down snakes on bite', () => {
    const p1 = makeSnakesPlayer('p1', 'red', true);
    const p2 = makeSnakesPlayer('p2', 'yellow');
    const state = createInitialGameState('SNK002', '2P', 'classic', [p1, p2], {
      gameType: 'snakes',
    });
    startGame(state);

    // At square 1, roll 3 -> lands on 4 (ladder 4 -> 25), grants bonus roll!
    applyDiceRoll(state, 3);
    const ladderMove = applyTokenMove(state, 0);
    expect(ladderMove.pathProgresses).toEqual([2, 3, 4, 25]);
    expect(ladderMove.toProgress).toBe(25);
    expect(ladderMove.ladderClimb).toEqual({ from: 4, to: 25 });
    expect(ladderMove.bonusRoll).toBe(true);
    expect(state.currentTurnColor).toBe('red');

    // Now at 25, roll 2 -> lands on 27 (snake 27 -> 5), passes turn to Yellow
    applyDiceRoll(state, 2);
    const snakeMove = applyTokenMove(state, 0);
    expect(snakeMove.pathProgresses).toEqual([26, 27, 5]);
    expect(snakeMove.toProgress).toBe(5);
    expect(snakeMove.snakeBite).toEqual({ from: 27, to: 5 });
    expect(snakeMove.bonusRoll).toBe(false);
    expect(state.currentTurnColor).toBe('yellow');
  });

  it('requires exact throw to reach 100 and completes match cleanly', () => {
    const p1 = makeSnakesPlayer('p1', 'red', true);
    const p2 = makeSnakesPlayer('p2', 'yellow');
    const state = createInitialGameState('SNK003', '2P', 'classic', [p1, p2], {
      gameType: 'snakes',
    });
    startGame(state);

    state.players[0].tokens[0].progress = 97;
    const overshoot = applyDiceRoll(state, 5);
    expect(overshoot.autoPassNoMoves).toBe(true);
    expect(state.players[0].tokens[0].progress).toBe(97);
    expect(state.currentTurnColor).toBe('yellow');

    state.currentTurnColor = 'red';
    state.hasRolled = false;
    applyDiceRoll(state, 3);
    const winMove = applyTokenMove(state, 0);
    expect(winMove.toProgress).toBe(SNAKES_FINISH_PROGRESS);
    expect(winMove.reachedHome).toBe(true);
    expect(winMove.gameFinished).toBe(true);
    expect(state.phase).toBe('finished');
    expect(state.winnerOrder).toEqual(['red', 'yellow']);
  });

  it('supports creating snakes rooms in RoomManager and auto-moves single token', () => {
    vi.useFakeTimers();
    const roomEvents: { room: string; event: string; payload: unknown }[] = [];
    const io = {
      to(room: string) {
        return {
          emit(event: string, payload: unknown) {
            roomEvents.push({ room, event, payload });
          },
        };
      },
    } as unknown as ConstructorParameters<typeof RoomManager>[0];

    const manager = new RoomManager(io);
    const host = new FakeSocket('sock-s1');
    const guest = new FakeSocket('sock-s2');
    manager.registerSocket(host as unknown as Parameters<RoomManager['registerSocket']>[0]);
    manager.registerSocket(guest as unknown as Parameters<RoomManager['registerSocket']>[0]);

    let res: { ok: true; roomCode: string; gameState: GameState } | null = null;
    host.trigger(
      'create_room',
      {
        name: 'Deep',
        sessionId: 'sess-s1',
        gameType: 'snakes',
        mode: '2P',
        variant: 'classic',
        autoMoveSingle: false,
      },
      (r: typeof res) => {
        res = r;
      }
    );
    expect(res?.ok).toBe(true);
    expect(res?.gameState.gameType).toBe('snakes');
    expect(res?.gameState.players[0].tokens).toHaveLength(1);
    expect(res?.gameState.players[0].tokens[0].progress).toBe(1);

    guest.trigger('join_room', { roomCode: res!.roomCode, name: 'Alex', sessionId: 'sess-s2' }, () => {});
    host.trigger('start_game');
    host.trigger('roll_dice');

    vi.advanceTimersByTime(800);
    const rolled = roomEvents.find((e) => e.event === 'dice_rolled');
    const moved = roomEvents.find((e) => e.event === 'token_moved');
    expect(rolled).toBeDefined();
    expect(moved).toBeDefined();
  });
});
