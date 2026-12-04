import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameState, MoveResultPayload, ReactionEvent } from '@ludo/shared';
import { EMPTY_ROOM_GRACE_MS, RoomManager } from '../src/roomManager.js';

class FakeSocket extends EventEmitter {
  joinedRooms = new Set<string>();
  emitted: { event: string; args: unknown[] }[] = [];

  constructor(public id: string) {
    super();
  }

  join(room: string) {
    this.joinedRooms.add(room);
  }

  leave(room: string) {
    this.joinedRooms.delete(room);
  }

  override emit(event: string, ...args: unknown[]): boolean {
    this.emitted.push({ event, args });
    return super.emit(event, ...args);
  }

  trigger(event: string, ...args: unknown[]) {
    return super.emit(event, ...args);
  }
}

function createMockIO() {
  const roomEvents: { room: string; event: string; payload: unknown }[] = [];
  const io = {
    to(room: string) {
      return {
        emit(event: string, payload: unknown) {
          roomEvents.push({ room, event, payload });
        },
      };
    },
  };
  return { io: io as unknown as ConstructorParameters<typeof RoomManager>[0], roomEvents };
}

describe('RoomManager Handler Integration', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('handles create, join, settings update, start, roll/auto-move, throwables, and reconnect', () => {
    vi.useFakeTimers();
    const { io, roomEvents } = createMockIO();
    const manager = new RoomManager(io);

    const host = new FakeSocket('sock-host');
    const guest = new FakeSocket('sock-guest');
    manager.registerSocket(host as unknown as Parameters<RoomManager['registerSocket']>[0]);
    manager.registerSocket(guest as unknown as Parameters<RoomManager['registerSocket']>[0]);

    let createdRes: { ok: true; roomCode: string; playerId: string; gameState: GameState } | null = null;
    host.trigger(
      'create_room',
      {
        name: 'Deep',
        sessionId: 'sess-host',
        mode: '2P',
        variant: 'quick',
        diceMode: 'fair_shoe',
        turnDurationMs: 0,
        botDifficulty: 'hard',
        autoMoveSingle: true,
      },
      (res: typeof createdRes) => {
        createdRes = res;
      }
    );

    expect(createdRes).not.toBeNull();
    expect(createdRes!.ok).toBe(true);
    const roomCode = createdRes!.roomCode;
    expect(roomCode).toHaveLength(6);
    expect(createdRes!.gameState.diceMode).toBe('fair_shoe');
    expect(createdRes!.gameState.turnDurationMs).toBe(0);
    expect(manager.hasPlayerSession(roomCode, 'sess-host')).toBe(true);
    expect(manager.hasPlayerSession(roomCode, 'unknown-sess')).toBe(false);

    let joinedRes: { ok: true; roomCode: string; playerId: string; gameState: GameState } | null = null;
    guest.trigger(
      'join_room',
      { roomCode, name: 'Alex', sessionId: 'sess-guest' },
      (res: typeof joinedRes) => {
        joinedRes = res;
      }
    );
    expect(joinedRes!.ok).toBe(true);
    expect(joinedRes!.gameState.players).toHaveLength(2);
    expect(joinedRes!.gameState.players[1].color).toBe('yellow');

    // Host updates settings
    host.trigger('update_settings', { turnDurationMs: 30_000, botDifficulty: 'easy' });
    const updated = roomEvents.filter((e) => e.event === 'room_updated').pop()?.payload as GameState;
    expect(updated.turnDurationMs).toBe(30_000);
    expect(updated.botDifficulty).toBe('easy');

    // Start game
    host.trigger('start_game');
    const started = roomEvents.find((e) => e.event === 'game_started')?.payload as GameState;
    expect(started.phase).toBe('playing');
    expect(started.currentTurnColor).toBe('red');

    // Host rolls; in quick mode only 1 token is active unless a 6 is rolled, so if validTokenIds.length === 1 auto-move fires at 950ms
    host.trigger('roll_dice');
    vi.advanceTimersByTime(1000);
    const rolled = roomEvents.find((e) => e.event === 'dice_rolled');
    expect(rolled).toBeDefined();
    if ((rolled?.payload as { validTokenIds: number[] }).validTokenIds.length === 1) {
      const moved = roomEvents.find((e) => e.event === 'token_moved')?.payload as MoveResultPayload;
      expect(moved).toBeDefined();
    }

    // Targeted throwable
    host.trigger('send_reaction', { emoji: '🌹', targetColor: 'yellow' });
    const reaction = roomEvents.find((e) => e.event === 'reaction')?.payload as ReactionEvent;
    expect(reaction.emoji).toBe('🌹');
    expect(reaction.targetColor).toBe('yellow');

    // Guest disconnects and reconnects with same sessionId
    guest.trigger('disconnect');
    const guest2 = new FakeSocket('sock-guest-2');
    manager.registerSocket(guest2 as unknown as Parameters<RoomManager['registerSocket']>[0]);
    let rejoinRes: { ok: true; playerId: string; gameState: GameState } | null = null;
    guest2.trigger(
      'join_room',
      { roomCode, name: 'Alex', sessionId: 'sess-guest' },
      (res: typeof rejoinRes) => {
        rejoinRes = res;
      }
    );
    expect(rejoinRes!.playerId).toBe(joinedRes!.playerId);
    expect(rejoinRes!.gameState.players[1].isConnected).toBe(true);
  });

  it('ends Stream call after 90s when all humans disconnect, or immediately when all leave', () => {
    vi.useFakeTimers();
    const { io } = createMockIO();
    const endedCalls: string[] = [];
    const manager = new RoomManager(io, (code) => endedCalls.push(code));

    const host = new FakeSocket('sock-1');
    manager.registerSocket(host as unknown as Parameters<RoomManager['registerSocket']>[0]);

    let code = '';
    host.trigger(
      'create_room',
      { name: 'Deep', sessionId: 's1', mode: '2P', variant: 'classic' },
      (res: { ok: boolean; roomCode?: string }) => {
        if (res.ok && res.roomCode) code = res.roomCode;
      }
    );

    // Disconnect -> waits EMPTY_ROOM_GRACE_MS (90s) before ending call
    host.trigger('disconnect');
    vi.advanceTimersByTime(EMPTY_ROOM_GRACE_MS - 1000);
    expect(endedCalls).toEqual([]);
    vi.advanceTimersByTime(1000);
    expect(endedCalls).toEqual([code]);

    // Explicit leave -> ends call immediately
    const host2 = new FakeSocket('sock-2');
    manager.registerSocket(host2 as unknown as Parameters<RoomManager['registerSocket']>[0]);
    let code2 = '';
    host2.trigger(
      'create_room',
      { name: 'Deep', sessionId: 's2', mode: '2P', variant: 'classic' },
      (res: { ok: boolean; roomCode?: string }) => {
        if (res.ok && res.roomCode) code2 = res.roomCode;
      }
    );
    host2.trigger('leave_room');
    expect(endedCalls).toEqual([code, code2]);
  });

  it('allows an AFK player taken over by a bot to reclaim human control mid-match', () => {
    vi.useFakeTimers();
    const { io, roomEvents } = createMockIO();
    const manager = new RoomManager(io, () => {});

    const host = new FakeSocket('sock-a');
    const guest = new FakeSocket('sock-b');
    manager.registerSocket(host as unknown as Parameters<RoomManager['registerSocket']>[0]);
    manager.registerSocket(guest as unknown as Parameters<RoomManager['registerSocket']>[0]);

    let roomCode = '';
    host.trigger(
      'create_room',
      { name: 'Deep', sessionId: 'sa', mode: '2P', variant: 'quick', turnDurationMs: 15_000 },
      (res: { ok: boolean; roomCode?: string }) => {
        if (res.ok && res.roomCode) roomCode = res.roomCode;
      }
    );
    guest.trigger('join_room', { roomCode, name: 'Alex', sessionId: 'sb' }, () => {});
    host.trigger('start_game');

    // Host misses 3 turns while guest plays fast -> host becomes bot
    for (let round = 0; round < 3; round++) {
      vi.advanceTimersByTime(15_000); // host times out
      guest.trigger('roll_dice');
      vi.advanceTimersByTime(1000); // auto-move single token (or move if 6)
      const latest = roomEvents[roomEvents.length - 1]?.payload as
        | GameState
        | { gameState: GameState };
      const st = 'gameState' in latest ? latest.gameState : latest;
      if (st.currentTurnColor === 'yellow' && st.hasRolled && st.validTokenIds.length > 0) {
        guest.trigger('move_token', { tokenId: st.validTokenIds[0] });
      }
      if (st.currentTurnColor === 'yellow' && !st.hasRolled) {
        vi.advanceTimersByTime(15_000);
      }
    }

    const beforeReclaim = roomEvents
      .filter((e) => e.event === 'turn_changed' || e.event === 'room_updated')
      .pop()?.payload as GameState | { gameState: GameState };
    const beforeState = 'gameState' in beforeReclaim ? beforeReclaim.gameState : beforeReclaim;
    expect(beforeState.players[0].isBot).toBe(true);

    // Host clicks Take Control Back
    host.trigger('reclaim_control');
    const afterState = roomEvents.filter((e) => e.event === 'room_updated').pop()?.payload as GameState;
    expect(afterState.players[0].isBot).toBe(false);
    expect(afterState.players[0].missedTurns).toBe(0);
    expect(afterState.lastActionText).toContain('took control back');
  });

  it('allows players to switch to open colors in the lobby and blocks taken seats', () => {
    const { io, roomEvents } = createMockIO();
    const manager = new RoomManager(io, () => {});

    const host = new FakeSocket('sock-c1');
    const guest = new FakeSocket('sock-c2');
    manager.registerSocket(host as unknown as Parameters<RoomManager['registerSocket']>[0]);
    manager.registerSocket(guest as unknown as Parameters<RoomManager['registerSocket']>[0]);

    let roomCode = '';
    host.trigger(
      'create_room',
      { name: 'Deep', sessionId: 'sc1', gameType: 'isto', mode: '4P', variant: 'classic' },
      (res: { ok: boolean; roomCode?: string }) => {
        if (res.ok && res.roomCode) roomCode = res.roomCode;
      }
    );
    guest.trigger('join_room', { roomCode, name: 'Alex', sessionId: 'sc2' }, () => {});

    // Host switches from red to free blue seat
    host.trigger('select_color', { color: 'blue' });
    let latest = roomEvents.filter((e) => e.event === 'room_updated').pop()?.payload as GameState;
    const deep = latest.players.find((p) => p.sessionId === 'sc1');
    expect(deep?.color).toBe('blue');
    expect(deep?.tokens.every((t) => t.color === 'blue')).toBe(true);

    // Guest tries to pick occupied blue -> gets error_toast
    guest.trigger('select_color', { color: 'blue' });
    expect(guest.emitted.some((e) => e.event === 'error_toast')).toBe(true);

    // Guest picks free red seat (just vacated by Deep)
    guest.trigger('select_color', { color: 'red' });
    latest = roomEvents.filter((e) => e.event === 'room_updated').pop()?.payload as GameState;
    expect(latest.players.find((p) => p.sessionId === 'sc2')?.color).toBe('red');

    // Switching is ignored after game starts
    host.trigger('start_game');
    host.trigger('select_color', { color: 'yellow' });
    const started = roomEvents.find((e) => e.event === 'game_started')?.payload as GameState;
    expect(started.players.find((p) => p.sessionId === 'sc1')?.color).toBe('blue');
  });
});
