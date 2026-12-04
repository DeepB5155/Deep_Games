export type PlayerColor = 'red' | 'green' | 'yellow' | 'blue';

export type GameType = 'ludo' | 'isto' | 'snakes';
export type GameMode = '2P' | '4P';
export type GameVariant = 'classic' | 'quick';
export type DiceMode = 'random' | 'fair_shoe';
export type BotDifficulty = 'easy' | 'medium' | 'hard';
export type RoomPhase = 'lobby' | 'playing' | 'finished';

export interface TokenState {
  id: number; // 0..3 (or 0..1 in quick mode)
  color: PlayerColor;
  /**
   * -1: in home yard
   * 0..50: on shared 52-tile outer track
   * 51..55: in private colored home column
   * 56: finished inside center triangle
   */
  progress: number;
}

export interface PlayerState {
  id: string;
  sessionId: string;
  name: string;
  color: PlayerColor;
  isHost: boolean;
  isBot: boolean;
  isConnected: boolean;
  missedTurns: number;
  finishedRank: number | null; // 1, 2, 3, 4
  hasCaptured?: boolean; // Isto: unlocks inner ring once >=1 capture (or auto-unlock)
  tokens: TokenState[];
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderColor: PlayerColor;
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

export interface ReactionEvent {
  id: string;
  senderId: string;
  senderColor: PlayerColor;
  targetColor?: PlayerColor;
  emoji: string;
  timestamp: number;
}

export interface GameState {
  roomCode: string;
  gameType: GameType;
  mode: GameMode;
  variant: GameVariant;
  diceMode: DiceMode;
  botDifficulty: BotDifficulty;
  autoMoveSingle: boolean;
  phase: RoomPhase;
  players: PlayerState[];
  currentTurnColor: PlayerColor | null;
  diceValue: number | null;
  pendingRolls?: number[];
  selectedRollIndex?: number | null;
  rollsLeft?: number;
  hasRolled: boolean;
  validTokenIds: number[];
  consecutiveSixes: number;
  turnDeadline: number | null; // Unix epoch ms (null when turnDurationMs === 0)
  turnDurationMs: number; // 0 = timer off
  lastActionText: string;
  winnerOrder: PlayerColor[];
}

export interface MoveResultPayload {
  playerColor: PlayerColor;
  tokenId: number;
  fromProgress: number;
  toProgress: number;
  pathProgresses: number[];
  captured: { color: PlayerColor; tokenId: number }[];
  ladderClimb?: { from: number; to: number };
  snakeBite?: { from: number; to: number };
  reachedHome: boolean;
  bonusRoll: boolean;
  gameFinished: boolean;
  gameState: GameState;
}

export interface DiceRollPayload {
  playerColor: PlayerColor;
  value: number;
  validTokenIds: number[];
  threeSixesForfeit: boolean;
  autoPassNoMoves: boolean;
  gameState: GameState;
}

export interface RoomSettingsPayload {
  gameType?: GameType;
  mode?: GameMode;
  variant?: GameVariant;
  diceMode?: DiceMode;
  turnDurationMs?: number;
  botDifficulty?: BotDifficulty;
  autoMoveSingle?: boolean;
}

// Socket.IO Event Contracts
export interface ClientToServerEvents {
  create_room: (
    payload: {
      name: string;
      sessionId: string;
      gameType?: GameType;
      mode: GameMode;
      variant: GameVariant;
      diceMode?: DiceMode;
      turnDurationMs?: number;
      botDifficulty?: BotDifficulty;
      autoMoveSingle?: boolean;
    },
    cb: (res: { ok: true; roomCode: string; playerId: string; gameState: GameState } | { ok: false; error: string }) => void
  ) => void;
  join_room: (
    payload: { roomCode: string; name: string; sessionId: string },
    cb: (res: { ok: true; roomCode: string; playerId: string; gameState: GameState } | { ok: false; error: string }) => void
  ) => void;
  update_settings: (payload: RoomSettingsPayload) => void;
  select_color: (payload: { color: PlayerColor }) => void;
  add_bot: () => void;
  remove_bot: (payload: { color: PlayerColor }) => void;
  start_game: () => void;
  play_again: () => void;
  roll_dice: () => void;
  select_roll: (payload: { index: number }) => void;
  move_token: (payload: { tokenId: number; rollIndex?: number }) => void;
  send_chat: (payload: { text: string }) => void;
  send_reaction: (payload: { emoji: string; targetColor?: PlayerColor }) => void;
  reclaim_control: () => void;
  leave_room: () => void;
}

export interface ServerToClientEvents {
  room_updated: (gameState: GameState) => void;
  game_started: (gameState: GameState) => void;
  dice_rolled: (payload: DiceRollPayload) => void;
  token_moved: (payload: MoveResultPayload) => void;
  turn_changed: (payload: { gameState: GameState; reason: 'pass' | 'timeout' | 'forfeit' | 'bot_takeover' }) => void;
  game_finished: (gameState: GameState) => void;
  chat_message: (msg: ChatMessage) => void;
  reaction: (reaction: ReactionEvent) => void;
  error_toast: (payload: { message: string }) => void;
}
