import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowUpRight,
  Bot,
  Check,
  Copy,
  Dices,
  Gamepad2,
  Grid2x2,
  HelpCircle,
  LogOut,
  Play,
  SlidersHorizontal,
  Trash2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ALLOWED_TURN_DURATIONS,
  COLOR_PALETTE,
  MODE_COLORS,
  type BotDifficulty,
  type DiceMode,
  type GameMode,
  type GameType,
  type GameVariant,
  type PlayerColor,
} from '@ludo/shared';
import { useSound } from './hooks/useSound';
import { useWakeLock } from './hooks/useWakeLock';
import { useLudoSocket } from './hooks/useSocket';
import { useLocalLudo } from './hooks/useLocalLudo';
import { getServerBaseUrl } from './lib/config';
import { LudoBoard } from './components/LudoBoard';
import { IstoBoard } from './components/IstoBoard';
import { SnakesBoard } from './components/SnakesBoard';
import { IstoRulesModal } from './components/IstoRulesModal';

const GAME_META: Record<
  GameType,
  { title: string; fullTitle: string; boardLabel: string; subtitle: string; desc: string; createDesc: string }
> = {
  ludo: {
    title: 'Ludo',
    fullTitle: 'Ludo',
    boardLabel: 'Ludo · 15×15',
    subtitle: '15×15 · Die',
    desc: 'Classic track & safe stars',
    createDesc: 'Choose 2 or 4 players, share the code, and play with live Stream video.',
  },
  isto: {
    title: 'Isto',
    fullTitle: 'Isto',
    boardLabel: 'Isto · 5×5',
    subtitle: '5×5 · Cowries',
    desc: 'Cut 1 to enter inner loop',
    createDesc: 'Throw 4 cowrie shells (1, 2, 3, 4, 8), capture 1 token to unlock the inner loop.',
  },
  snakes: {
    title: 'Snakes',
    fullTitle: 'Snakes & Ladders',
    boardLabel: 'Snakes · 10×10',
    subtitle: '10×10 · 1–100',
    desc: 'Ladders boost, snakes bite',
    createDesc: 'Race from 1 to 100 — climb ladders for bonus rolls and dodge snakes!',
  },
};
import {
  PlayerHudRow,
  StreamMediaControls,
  StreamRoomProvider,
  useRoomStreamCall,
} from './components/VideoGrid';
import { ChatDrawer } from './components/ChatDrawer';
import { WinnerModal } from './components/WinnerModal';

const NAME_STORAGE_KEY = 'ludo_live_display_name';

function getInitialRoomFromUrl(): string {
  const params = new URLSearchParams(window.location.search);
  const queryRoom = params.get('room');
  if (queryRoom) return queryRoom.toUpperCase().slice(0, 6);
  const pathMatch = window.location.pathname.match(/\/room\/([A-Za-z0-9]+)/i);
  return pathMatch ? pathMatch[1].toUpperCase().slice(0, 6) : '';
}

export function App() {
  const sounds = useSound();
  const socket = useLudoSocket(sounds);
  const local = useLocalLudo(sounds);

  const [displayName, setDisplayName] = useState<string>(
    () => localStorage.getItem(NAME_STORAGE_KEY) || 'Player'
  );
  const [editingName, setEditingName] = useState(false);
  const [codeDigits, setCodeDigits] = useState<string[]>(() => {
    const initial = getInitialRoomFromUrl();
    return Array.from({ length: 6 }, (_, i) => initial[i] ?? '');
  });
  const [hasInvitePrefill] = useState<boolean>(() => getInitialRoomFromUrl().length === 6);
  const codeInputsRef = useRef<(HTMLInputElement | null)[]>([]);

  const [gameType, setGameType] = useState<GameType>('ludo');
  const [mode, setMode] = useState<GameMode>('4P');
  const [variant, setVariant] = useState<GameVariant>('classic');
  const [diceMode, setDiceMode] = useState<DiceMode>('fair_shoe');
  const [turnDurationMs, setTurnDurationMs] = useState<number>(20_000);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('medium');
  const [autoMoveSingle, setAutoMoveSingle] = useState<boolean>(true);
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [activePickerColor, setActivePickerColor] = useState<PlayerColor | null>(null);
  const [showIstoRules, setShowIstoRules] = useState(false);
  const [wakingServer, setWakingServer] = useState(false);

  // Pre-warm sleeping backend (e.g. Render free tier cold start) & show helpful status after 3.5s
  useEffect(() => {
    if (socket.connected) {
      setWakingServer(false);
      return;
    }
    const baseUrl = getServerBaseUrl();
    void fetch(`${baseUrl}/api/health`).catch(() => {});
    const timer = setTimeout(() => {
      setWakingServer(true);
    }, 3500);
    return () => clearTimeout(timer);
  }, [socket.connected]);

  const joinCode = codeDigits.join('');

  const isLocal = Boolean(local.gameState);
  const gameState = local.gameState ?? socket.gameState;
  const rollingDice = isLocal ? local.rollingDice : socket.rollingDice;
  const animatingToken = isLocal ? local.animatingToken : socket.animatingToken;
  const captureEffect = isLocal ? local.captureEffect : socket.captureEffect;
  const homeEffect = isLocal ? local.homeEffect : socket.homeEffect;

  const activeTurnPlayer = useMemo(
    () => gameState?.players.find((p) => p.color === gameState.currentTurnColor) ?? null,
    [gameState]
  );

  const me = useMemo(() => {
    if (!gameState) return null;
    if (isLocal) {
      if (activeTurnPlayer && !activeTurnPlayer.isBot) return activeTurnPlayer;
      return gameState.players[0] ?? null;
    }
    return gameState.players.find((p) => p.id === socket.playerId) ?? null;
  }, [gameState, isLocal, activeTurnPlayer, socket.playerId]);

  // Each online player sees their own assigned color corner & HUD card at Bottom-Left
  const perspectiveColor: PlayerColor =
    (isLocal ? gameState?.players[0]?.color : me?.color) ?? 'red';

  useWakeLock(gameState?.phase === 'playing');

  const media = useRoomStreamCall(
    !isLocal && socket.gameState?.roomCode ? socket.gameState.roomCode : null,
    socket.sessionId,
    me?.name || displayName || 'Player'
  );

  useEffect(() => {
    if (!isLocal && socket.gameState?.roomCode) {
      const nextUrl = `${window.location.pathname.startsWith('/room/') ? '/' : window.location.pathname}?room=${socket.gameState.roomCode}`;
      window.history.replaceState(null, '', nextUrl);
    }
  }, [isLocal, socket.gameState?.roomCode]);

  const isMyTurn = Boolean(
    gameState?.phase === 'playing' &&
      me &&
      !me.isBot &&
      me.color === gameState.currentTurnColor
  );
  const canRoll = Boolean(
    isMyTurn &&
      !rollingDice &&
      (isLocal || !socket.rollPending) &&
      (gameState?.gameType === 'isto'
        ? (gameState.rollsLeft ?? (gameState.hasRolled ? 0 : 1)) > 0
        : !gameState?.hasRolled)
  );

  const handleRollDice = isLocal ? local.rollDice : socket.rollDice;
  const handleSelectRoll = isLocal ? local.selectRoll : socket.selectRoll;
  const handleMoveToken = (tokenId: number) =>
    (isLocal ? local.moveToken : socket.moveToken)(
      tokenId,
      gameState?.selectedRollIndex ?? undefined
    );

  // Laptop Keyboard Shortcuts: Space/Enter = Roll, 1-4 = Move Valid Token
  useEffect(() => {
    if (!gameState || gameState.phase !== 'playing') return;

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.code === 'Space' || e.key === 'Enter') && canRoll && !e.repeat) {
        e.preventDefault();
        handleRollDice();
        return;
      }

      if (isMyTurn && gameState.hasRolled && ['1', '2', '3', '4'].includes(e.key)) {
        const tokenId = Number(e.key) - 1;
        if (gameState.validTokenIds.includes(tokenId)) {
          e.preventDefault();
          handleMoveToken(tokenId);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, canRoll, isMyTurn, handleRollDice, handleMoveToken]);

  const persistName = (raw: string) => {
    setDisplayName(raw);
    localStorage.setItem(NAME_STORAGE_KEY, raw);
  };

  const handleCodeDigitChange = (index: number, raw: string) => {
    const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!clean) {
      setCodeDigits((prev) => {
        const copy = [...prev];
        copy[index] = '';
        return copy;
      });
      return;
    }

    // Handle pasting full code into any box
    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split('');
      setCodeDigits((prev) => prev.map((_, i) => chars[i] ?? ''));
      const focusIdx = Math.min(chars.length, 5);
      codeInputsRef.current[focusIdx]?.focus();
      return;
    }

    setCodeDigits((prev) => {
      const copy = [...prev];
      copy[index] = clean;
      return copy;
    });
    if (index < 5) {
      codeInputsRef.current[index + 1]?.focus();
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setFormError('Enter your name first.');
      setEditingName(true);
      return;
    }
    setBusy(true);
    setFormError(null);
    const res = await socket.createRoom(displayName, mode, variant, {
      gameType,
      diceMode,
      turnDurationMs,
      botDifficulty,
      autoMoveSingle,
    });
    setBusy(false);
    if (!res.ok) setFormError(res.error);
  };

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setFormError('Enter your name first.');
      setEditingName(true);
      return;
    }
    if (joinCode.length < 6) {
      setFormError('Enter all 6 characters of the room code.');
      return;
    }
    setBusy(true);
    setFormError(null);
    const res = await socket.joinRoom(joinCode, displayName);
    setBusy(false);
    if (!res.ok) setFormError(res.error);
  };

  const copyInviteLink = async () => {
    if (!gameState || isLocal) return;
    const url = `${window.location.origin}/?room=${gameState.roomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      socket.showToast(`Share code: ${gameState.roomCode}`);
    }
  };

  const leaveMatch = () => {
    if (isLocal) {
      local.leaveLocalMatch();
    } else {
      socket.leaveRoom();
      window.history.replaceState(null, '', '/');
    }
  };

  // ==================== HOME / PLAY ONLINE SCREEN (PlayLudoLive aesthetic) ====================
  if (!gameState) {
    return (
      <div className="ludo-bg-scene min-h-screen px-4 py-6 sm:px-6 sm:py-10">
        <div className="mx-auto flex w-full max-w-[560px] flex-col gap-5">
          {/* Header */}
          <div className="flex items-center justify-between">
            <h1 className="font-display text-xl font-bold tracking-tight text-[#eef0f8]">
              Deep <span className="text-[#e3b34a]">Games</span>
            </h1>
            <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-semibold text-[#9aa0b5]">
              <span
                className={`h-2 w-2 rounded-full ${
                  socket.connected
                    ? 'bg-[#30a46c]'
                    : wakingServer
                      ? 'animate-pulse bg-[#e3b34a]'
                      : 'bg-[#e5484d]'
                }`}
              />
              {socket.connected
                ? 'Server Live'
                : wakingServer
                  ? 'Waking server (~30-50s)...'
                  : 'Connecting...'}
            </span>
          </div>

          {/* 1. Profile Glass Bar */}
          <div className="ludo-glass flex items-center justify-between gap-3 rounded-3xl px-4 py-3.5">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#f3d078] to-[#e3b34a] font-display text-sm font-extrabold text-[#1c1503] shadow">
                {(displayName.trim() || 'P').slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                {editingName ? (
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => persistName(e.target.value)}
                    onBlur={() => setEditingName(false)}
                    onKeyDown={(e) => e.key === 'Enter' && setEditingName(false)}
                    autoFocus
                    maxLength={18}
                    placeholder="Your name"
                    className="w-full rounded-lg border border-[#e3b34a]/50 bg-[#0b0d16] px-2.5 py-1 text-sm font-bold text-[#eef0f8] outline-none"
                  />
                ) : (
                  <>
                    <p className="truncate font-display text-sm font-bold text-[#eef0f8]">
                      {displayName.trim() || 'Guest Player'}
                    </p>
                    <p className="flex items-center gap-1.5 text-xs text-[#9aa0b5]">
                      <span className="inline-block h-2 w-2 rounded-full bg-[#30a46c]" />
                      Online · ready to play with video
                    </p>
                  </>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setEditingName((v) => !v)}
              className="shrink-0 text-xs font-semibold text-[#e3b34a] hover:text-[#f3d078]"
            >
              {editingName ? 'Done' : 'Edit'}
            </button>
          </div>

          {formError && (
            <div className="rounded-2xl border border-[#e5484d]/40 bg-[#e5484d]/15 px-4 py-3 text-sm text-[#f2555a]">
              {formError}
            </div>
          )}

          {/* 2. Separate Game Selector: Ludo · Isto · Snakes */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {(
              [
                { id: 'ludo' as GameType, Icon: Dices },
                { id: 'isto' as GameType, Icon: Grid2x2 },
                { id: 'snakes' as GameType, Icon: ArrowUpRight },
              ] as const
            ).map(({ id, Icon }) => {
              const selected = gameType === id;
              const meta = GAME_META[id];
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setGameType(id)}
                  className={`ludo-glass relative flex flex-col items-start rounded-2xl border p-2.5 text-left transition-all sm:rounded-3xl sm:p-4 ${
                    selected
                      ? 'border-[#e3b34a] bg-[#e3b34a]/12 shadow-[0_0_26px_-8px_rgba(227,179,74,0.65)]'
                      : 'border-white/10 opacity-80 hover:border-white/25 hover:opacity-100'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-xl border sm:h-9 sm:w-9 ${
                        selected
                          ? 'border-[#e3b34a]/60 bg-[#e3b34a]/20 text-[#f3d078]'
                          : 'border-white/10 bg-white/5 text-[#9aa0b5]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    </span>
                    <span
                      className={`hidden rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide sm:inline-block ${
                        selected
                          ? 'bg-[#e3b34a] text-[#1c1503]'
                          : 'bg-white/10 text-[#9aa0b5]'
                      }`}
                    >
                      {selected ? 'Active' : 'Pick'}
                    </span>
                  </div>
                  <h2 className="font-display mt-2 text-sm font-extrabold text-[#eef0f8] sm:mt-3 sm:text-lg">
                    {meta.title}
                  </h2>
                  <p className="text-[10px] font-bold text-[#f3d078] sm:text-[11px]">{meta.subtitle}</p>
                  <p className="mt-0.5 hidden text-[11px] text-[#9aa0b5] sm:block">{meta.desc}</p>
                </button>
              );
            })}
          </div>

          {/* 3. Create a Room Glass Card */}
          <form
            onSubmit={handleCreate}
            className="ludo-glass relative overflow-hidden rounded-3xl p-6"
          >
            {/* Subtle top-right emerald tint */}
            <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[#30a46c]/15 blur-2xl" />

            <div className="relative flex items-start justify-between gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#30a46c]/30 bg-[#30a46c]/15 text-[#4cc38a]">
                <Users className="h-5 w-5" />
              </div>
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-[#9aa0b5] hover:text-[#eef0f8]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#e3b34a]" />
                {showAdvanced ? 'Hide rules' : 'Room rules'}
              </button>
            </div>

            <h2 className="font-display mt-4 text-xl font-bold text-[#eef0f8]">
              Create {GAME_META[gameType].fullTitle} room
            </h2>
            <p className="mt-1 text-sm text-[#9aa0b5]">{GAME_META[gameType].createDesc}</p>

            {/* Primary Table Size + Variant Pills */}
            <div className={`mt-4 grid gap-2.5 ${gameType === 'snakes' ? 'grid-cols-1' : 'grid-cols-2'}`}>
              <div className="flex rounded-2xl border border-white/10 bg-[#0b0d16]/70 p-1">
                {(['2P', '4P'] as GameMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={`flex-1 rounded-xl py-2 text-xs font-bold transition ${
                      mode === m
                        ? 'bg-[#e3b34a] text-[#1c1503]'
                        : 'text-[#9aa0b5] hover:text-[#eef0f8]'
                    }`}
                  >
                    {m === '2P' ? '2 Players' : '4 Players'}
                  </button>
                ))}
              </div>

              {gameType !== 'snakes' && (
                <div className="flex rounded-2xl border border-white/10 bg-[#0b0d16]/70 p-1">
                  {(['classic', 'quick'] as GameVariant[]).map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setVariant(v)}
                      className={`flex-1 rounded-xl py-2 text-xs font-bold capitalize transition ${
                        variant === v
                          ? 'bg-[#30a46c] text-white'
                          : 'text-[#9aa0b5] hover:text-[#eef0f8]'
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Expandable Rules Options */}
            {showAdvanced && (
              <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-2xl border border-white/8 bg-[#0b0d16]/60 p-3">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#9aa0b5]">
                    Dice Engine
                  </span>
                  <div className="mt-1 flex gap-1">
                    {(
                      [
                        ['fair_shoe', 'Fair Shoe'],
                        ['random', 'Random'],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setDiceMode(val)}
                        className={`flex-1 rounded-lg py-1.5 text-[11px] font-bold ${
                          diceMode === val
                            ? 'bg-[#e3b34a] text-[#1c1503]'
                            : 'bg-white/5 text-[#9aa0b5]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#9aa0b5]">
                    Turn Timer
                  </span>
                  <div className="mt-1 grid grid-cols-4 gap-1">
                    {ALLOWED_TURN_DURATIONS.map((ms) => (
                      <button
                        key={ms}
                        type="button"
                        onClick={() => setTurnDurationMs(ms)}
                        className={`rounded-lg py-1.5 text-[11px] font-bold ${
                          turnDurationMs === ms
                            ? 'bg-[#e3b34a] text-[#1c1503]'
                            : 'bg-white/5 text-[#9aa0b5]'
                        }`}
                      >
                        {ms === 0 ? 'Off' : `${ms / 1000}s`}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#9aa0b5]">
                    Bot Level
                  </span>
                  <div className="mt-1 flex gap-1">
                    {(['easy', 'medium', 'hard'] as BotDifficulty[]).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setBotDifficulty(lvl)}
                        className={`flex-1 rounded-lg py-1.5 text-[11px] font-bold capitalize ${
                          botDifficulty === lvl
                            ? 'bg-[#e3b34a] text-[#1c1503]'
                            : 'bg-white/5 text-[#9aa0b5]'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#9aa0b5]">
                    Auto-Move Single
                  </span>
                  <button
                    type="button"
                    onClick={() => setAutoMoveSingle((v) => !v)}
                    className={`mt-1 w-full rounded-lg py-1.5 text-[11px] font-bold ${
                      autoMoveSingle
                        ? 'bg-[#30a46c]/25 text-[#4cc38a]'
                        : 'bg-white/5 text-[#9aa0b5]'
                    }`}
                  >
                    {autoMoveSingle ? 'Enabled' : 'Manual'}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busy || !socket.connected}
              className="ludo-gold-cta mt-5 flex h-14 w-full items-center justify-center rounded-2xl text-base font-semibold transition"
            >
              {socket.connected
                ? `Create ${GAME_META[gameType].title} room`
                : wakingServer
                  ? 'Waking up server (~30-50s)...'
                  : 'Connecting...'}
            </button>
          </form>

          {/* 4. Join a Room Glass Card (6 segmented code boxes) */}
          <form
            onSubmit={handleJoin}
            className={`ludo-glass rounded-3xl p-6 ${
              hasInvitePrefill && joinCode.length === 6
                ? 'border-[#e3b34a]/70 shadow-[0_0_28px_-8px_rgba(227,179,74,0.55)]'
                : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-[#eef0f8]">
                Join a room
              </h2>
              {hasInvitePrefill && joinCode.length === 6 && (
                <span className="rounded-full border border-[#e3b34a]/45 bg-[#e3b34a]/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#f3d078]">
                  Invite ready
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-[#9aa0b5]">
              {hasInvitePrefill && joinCode.length === 6
                ? `Room ${joinCode} is pre-filled from your invite link — tap Join room to enter!`
                : 'Enter the 6-character code your friend shared (auto-loads Ludo, Isto, or Snakes).'}
            </p>

            <div className="mt-4 grid grid-cols-6 gap-2 sm:gap-2.5">
              {codeDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    codeInputsRef.current[idx] = el;
                  }}
                  type="text"
                  inputMode="text"
                  maxLength={6}
                  value={digit}
                  onChange={(e) => handleCodeDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Backspace' && !digit && idx > 0) {
                      codeInputsRef.current[idx - 1]?.focus();
                    }
                  }}
                  placeholder="·"
                  aria-label={`Room code character ${idx + 1}`}
                  className="font-display h-14 w-full rounded-2xl border border-white/10 bg-white/[0.04] text-center text-2xl font-extrabold uppercase text-[#eef0f8] placeholder-white/25 caret-[#e3b34a] shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] outline-none transition focus:border-[#e3b34a] sm:h-16"
                />
              ))}
            </div>

            <button
              type="submit"
              disabled={busy || !socket.connected || joinCode.length < 6}
              className="ludo-gold-cta mt-5 flex h-14 w-full items-center justify-center rounded-2xl text-base font-semibold transition"
            >
              Join room
            </button>
          </form>

          {/* 5. Offline Pass & Play / Play vs Bots */}
          <div className="ludo-glass rounded-3xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#eef0f8]">
                  Play {GAME_META[gameType].title} Offline or vs AI
                </h3>
                <p className="text-xs text-[#9aa0b5]">
                  Same-device Pass & Play or instant solo match against {botDifficulty} bots.
                </p>
              </div>
              <div className="flex w-full gap-2 sm:w-auto">
                <button
                  type="button"
                  onClick={() =>
                    local.startLocalMatch({
                      playerName: displayName,
                      gameType,
                      mode,
                      variant,
                      diceMode,
                      botDifficulty,
                      autoMoveSingle,
                      vsBots: false,
                    })
                  }
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs font-bold text-[#eef0f8] hover:bg-white/10 sm:flex-none"
                >
                  <Gamepad2 className="h-4 w-4 text-[#4cc38a]" />
                  Pass & Play
                </button>
                <button
                  type="button"
                  onClick={() =>
                    local.startLocalMatch({
                      playerName: displayName,
                      gameType,
                      mode,
                      variant,
                      diceMode,
                      botDifficulty,
                      autoMoveSingle,
                      vsBots: true,
                    })
                  }
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#e3b34a]/30 bg-[#e3b34a]/15 px-3.5 py-2.5 text-xs font-bold text-[#f3d078] hover:bg-[#e3b34a]/25 sm:flex-none"
                >
                  <Bot className="h-4 w-4" />
                  Play vs AI
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== IN-GAME / WAITING LOBBY SCREEN ====================
  const maxSeats = MODE_COLORS[gameState.mode].length;

  return (
    <StreamRoomProvider media={media}>
      <div className="ludo-bg-scene relative flex min-h-screen w-full flex-col overflow-x-hidden text-[#eef0f8]">
        {/* Floating Top HUD Bar (PlayLudoLive style) */}
        <header className="z-30 flex w-full items-center justify-between gap-1.5 px-2.5 py-2.5 sm:gap-2 sm:px-6 sm:py-3">
          {/* Top-Left Glass Leave Button */}
          <button
            type="button"
            onClick={leaveMatch}
            className="ludo-glass font-display flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-[#eef0f8] transition hover:bg-white/10 sm:h-11 sm:gap-2 sm:px-3.5 sm:text-sm"
            title="Leave match"
          >
            <LogOut className="h-4 w-4 text-[#9aa0b5]" />
            <span className="hidden sm:inline">Leave</span>
          </button>

          {/* Top-Right Glass Pill Toolbar */}
          <div className="ludo-glass flex min-w-0 items-center gap-0.5 rounded-2xl px-1.5 py-1 sm:gap-1 sm:px-2">
            {!isLocal && (
              <button
                type="button"
                onClick={copyInviteLink}
                className="flex h-8 items-center gap-1 rounded-xl px-2 text-[11px] font-bold tracking-wider text-[#f3d078] transition hover:bg-white/10 sm:h-9 sm:gap-1.5 sm:px-2.5 sm:text-xs"
                title="Copy invite link"
              >
                <span>{gameState.roomCode}</span>
                {copiedLink ? (
                  <Check className="h-3.5 w-3.5 text-[#4cc38a]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            )}

            {!isLocal && <StreamMediaControls media={media} />}

            {!isLocal && <span className="mx-0.5 h-4 w-px bg-white/10" />}

            <button
              type="button"
              onClick={sounds.toggleMute}
              className="flex h-8 w-8 items-center justify-center rounded-xl text-[#9aa0b5] transition hover:bg-white/10 hover:text-white sm:h-9 sm:w-9"
              title={sounds.muted ? 'Unmute Game Sound FX' : 'Mute Game Sound FX'}
            >
              {sounds.muted ? (
                <VolumeX className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              )}
            </button>
          </div>
        </header>

        {/* Toast Notification */}
        {socket.toast && (
          <div className="ludo-glass fixed left-1/2 top-16 z-50 -translate-x-1/2 rounded-2xl border-[#e3b34a]/40 px-4 py-2 text-sm font-semibold text-[#f3d078]">
            {socket.toast}
          </div>
        )}

        {/* Main Centered Play Area */}
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-3 px-2.5 pb-16 pt-1 sm:px-6">
          {gameState.phase === 'lobby' ? (
            /* Waiting Lobby Card */
            <div className="ludo-glass w-full max-w-[540px] rounded-3xl p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-lg font-bold text-[#eef0f8]">
                      Waiting Room ({gameState.players.length}/{maxSeats})
                    </h2>
                    <span className="rounded-full border border-[#e3b34a]/40 bg-[#e3b34a]/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#f3d078]">
                      {GAME_META[gameState.gameType ?? 'ludo'].boardLabel}
                    </span>
                  </div>
                  <p className="text-xs text-[#9aa0b5]">
                    Share invite link — live Stream video starts as friends join.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={copyInviteLink}
                  className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-[#f3d078] hover:bg-white/15"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copiedLink ? 'Copied!' : 'Copy Invite'}
                </button>
              </div>

              {/* Lobby Video Preview Row */}
              <div className="mt-4 space-y-2">
                <PlayerHudRow
                  gameState={gameState}
                  position="top"
                  myId={me?.id ?? null}
                  myColor={me?.color ?? null}
                  perspectiveColor={perspectiveColor}
                  rollingDice={false}
                  canRoll={false}
                  reactions={socket.reactions}
                  media={media}
                  isLocal={isLocal}
                  onRollDice={handleRollDice}
                />
                <PlayerHudRow
                  gameState={gameState}
                  position="bottom"
                  myId={me?.id ?? null}
                  myColor={me?.color ?? null}
                  perspectiveColor={perspectiveColor}
                  rollingDice={false}
                  canRoll={false}
                  reactions={socket.reactions}
                  media={media}
                  isLocal={isLocal}
                  onRollDice={handleRollDice}
                />
              </div>

              {/* Host Settings */}
              {me?.isHost && (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-y border-white/10 py-3">
                  <div className="flex rounded-xl bg-[#0b0d16]/75 p-1">
                    {(['ludo', 'isto', 'snakes'] as GameType[]).map((gt) => (
                      <button
                        key={gt}
                        type="button"
                        onClick={() => socket.updateSettings({ gameType: gt })}
                        className={`rounded-lg px-2.5 py-1 text-xs font-bold uppercase ${
                          gameState.gameType === gt
                            ? 'bg-[#e3b34a] text-[#1c1503]'
                            : 'text-[#9aa0b5] hover:text-white'
                        }`}
                      >
                        {GAME_META[gt].title}
                      </button>
                    ))}
                  </div>

                  <div className="flex rounded-xl bg-[#0b0d16]/75 p-1">
                    {(['2P', '4P'] as GameMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => socket.updateSettings({ mode: m })}
                        className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                          gameState.mode === m
                            ? 'bg-[#e3b34a] text-[#1c1503]'
                            : 'text-[#9aa0b5] hover:text-white'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>

                  {gameState.gameType !== 'snakes' && (
                    <div className="flex rounded-xl bg-[#0b0d16]/75 p-1">
                      {(['classic', 'quick'] as GameVariant[]).map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => socket.updateSettings({ variant: v })}
                          className={`rounded-lg px-2.5 py-1 text-xs font-bold capitalize ${
                            gameState.variant === v
                              ? 'bg-[#30a46c] text-white'
                              : 'text-[#9aa0b5] hover:text-white'
                          }`}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  )}

                  <select
                    value={gameState.diceMode}
                    onChange={(e) =>
                      socket.updateSettings({ diceMode: e.target.value as DiceMode })
                    }
                    className="rounded-xl border border-white/10 bg-[#0b0d16] px-2.5 py-1.5 text-xs font-semibold text-[#eef0f8] outline-none"
                  >
                    <option value="fair_shoe">Dice: Fair Shoe</option>
                    <option value="random">Dice: Random</option>
                  </select>

                  <select
                    value={gameState.turnDurationMs}
                    onChange={(e) =>
                      socket.updateSettings({ turnDurationMs: Number(e.target.value) })
                    }
                    className="rounded-xl border border-white/10 bg-[#0b0d16] px-2.5 py-1.5 text-xs font-semibold text-[#eef0f8] outline-none"
                  >
                    {ALLOWED_TURN_DURATIONS.map((ms) => (
                      <option key={ms} value={ms}>
                        Timer: {ms === 0 ? 'Off' : `${ms / 1000}s`}
                      </option>
                    ))}
                  </select>

                  <select
                    value={gameState.botDifficulty}
                    onChange={(e) =>
                      socket.updateSettings({ botDifficulty: e.target.value as BotDifficulty })
                    }
                    className="rounded-xl border border-white/10 bg-[#0b0d16] px-2.5 py-1.5 text-xs font-semibold text-[#eef0f8] outline-none"
                  >
                    <option value="easy">Bot: Easy</option>
                    <option value="medium">Bot: Med</option>
                    <option value="hard">Bot: Hard</option>
                  </select>

                  {gameState.players.length < maxSeats && (
                    <button
                      type="button"
                      onClick={socket.addBot}
                      className="ml-auto flex items-center gap-1.5 rounded-xl bg-indigo-500/20 px-3 py-1.5 text-xs font-bold text-indigo-300 hover:bg-indigo-500/30"
                    >
                      <Bot className="h-3.5 w-3.5" />
                      Add Bot
                    </button>
                  )}
                </div>
              )}

              {/* Seat List */}
              <div className="mt-4 space-y-2">
                {MODE_COLORS[gameState.mode].map((color) => {
                  const p = gameState.players.find((pl) => pl.color === color);
                  const palette = COLOR_PALETTE[color];
                  return (
                    <div
                      key={color}
                      className="flex items-center justify-between rounded-2xl border border-white/8 bg-[#0b0d16]/70 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          style={{ backgroundColor: palette.hex }}
                          className="h-3 w-3 rounded-full"
                        />
                        {p ? (
                          <span className="text-sm font-semibold text-[#eef0f8]">
                            {p.name}{' '}
                            {p.id === me?.id && (
                              <span className="ml-1 rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold text-[#eef0f8]">
                                YOU
                              </span>
                            )}
                            {p.isHost && (
                              <span className="ml-1 rounded bg-[#e3b34a]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#f3d078]">
                                HOST
                              </span>
                            )}
                            {p.isBot && (
                              <span className="ml-1 rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-bold text-indigo-300">
                                BOT
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="text-xs italic text-[#9aa0b5]">
                            Open {palette.name} seat
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {!p && me && !isLocal && (
                          <button
                            type="button"
                            onClick={() => socket.selectColor(color)}
                            style={{ borderColor: `${palette.hex}66`, color: palette.hex }}
                            className="rounded-lg border bg-white/5 px-2.5 py-1 text-[11px] font-bold transition hover:bg-white/10"
                          >
                            Switch to {palette.name}
                          </button>
                        )}
                        {p?.isBot && me?.isHost && (
                          <button
                            type="button"
                            onClick={() => socket.removeBot(p.color)}
                            className="rounded p-1 text-[#9aa0b5] hover:bg-white/10 hover:text-[#f2555a]"
                            title="Remove Bot"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {me?.isHost ? (
                <button
                  type="button"
                  onClick={socket.startGame}
                  disabled={gameState.players.length < 2}
                  className="ludo-gold-cta mt-5 flex h-13 w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Start Match
                </button>
              ) : (
                <p className="mt-5 text-center text-xs font-medium text-[#9aa0b5]">
                  Waiting for host to start the match...
                </p>
              )}
            </div>
          ) : (
            /* Active Match Board + Corner Player HUD Cards */
            <>
              <PlayerHudRow
                gameState={gameState}
                position="top"
                myId={me?.id ?? null}
                myColor={me?.color ?? null}
                perspectiveColor={perspectiveColor}
                rollingDice={rollingDice}
                canRoll={canRoll}
                reactions={socket.reactions}
                speechBubbles={!isLocal ? socket.speechBubbles : undefined}
                activePickerColor={activePickerColor}
                onTogglePicker={(c) =>
                  setActivePickerColor((prev) => (c && prev === c ? null : c))
                }
                media={media}
                isLocal={isLocal}
                onRollDice={handleRollDice}
                onSelectRoll={handleSelectRoll}
                onSendReaction={!isLocal ? socket.sendReaction : undefined}
              />

              {gameState.gameType === 'snakes' ? (
                <SnakesBoard
                  gameState={gameState}
                  myColor={me?.color ?? null}
                  animatingToken={animatingToken}
                  captureEffect={captureEffect}
                  homeEffect={homeEffect}
                  onMoveToken={handleMoveToken}
                />
              ) : gameState.gameType === 'isto' ? (
                <IstoBoard
                  gameState={gameState}
                  myColor={me?.color ?? null}
                  perspectiveColor={perspectiveColor}
                  animatingToken={animatingToken}
                  captureEffect={captureEffect}
                  homeEffect={homeEffect}
                  onMoveToken={handleMoveToken}
                />
              ) : (
                <LudoBoard
                  gameState={gameState}
                  myColor={me?.color ?? null}
                  perspectiveColor={perspectiveColor}
                  animatingToken={animatingToken}
                  captureEffect={captureEffect}
                  homeEffect={homeEffect}
                  onMoveToken={handleMoveToken}
                />
              )}

              <PlayerHudRow
                gameState={gameState}
                position="bottom"
                myId={me?.id ?? null}
                myColor={me?.color ?? null}
                perspectiveColor={perspectiveColor}
                rollingDice={rollingDice}
                canRoll={canRoll}
                reactions={socket.reactions}
                speechBubbles={!isLocal ? socket.speechBubbles : undefined}
                activePickerColor={activePickerColor}
                onTogglePicker={(c) =>
                  setActivePickerColor((prev) => (c && prev === c ? null : c))
                }
                media={media}
                isLocal={isLocal}
                onRollDice={handleRollDice}
                onSelectRoll={handleSelectRoll}
                onSendReaction={!isLocal ? socket.sendReaction : undefined}
              />

              {!isLocal && me?.isBot && (
                <div className="ludo-glass flex w-full max-w-[540px] items-center justify-between gap-3 rounded-2xl border-[#e3b34a]/45 px-4 py-2.5">
                  <span className="flex items-center gap-2 text-xs font-semibold text-[#f3d078] sm:text-sm">
                    <Bot className="h-4 w-4 shrink-0" />
                    Bot is playing your seat right now.
                  </span>
                  <button
                    type="button"
                    onClick={socket.reclaimControl}
                    className="ludo-gold-cta shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold transition hover:scale-105 active:scale-95"
                  >
                    Take Control Back
                  </button>
                </div>
              )}

              <p className="text-center text-xs font-medium text-[#9aa0b5]">
                {gameState.lastActionText}
              </p>
              {gameState.gameType === 'isto' && (
                <button
                  type="button"
                  onClick={() => setShowIstoRules(true)}
                  className="ludo-glass flex items-center gap-1.5 rounded-full border border-[#e3b34a]/35 px-3.5 py-1.5 text-[11px] font-bold text-[#f3d078] transition hover:border-[#e3b34a] hover:bg-[#e3b34a]/15"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  See Isto Rules
                </button>
              )}
            </>
          )}
        </main>

        {/* Floating Gold Chat Button (Online rooms) */}
        {!isLocal && (
          <ChatDrawer
            messages={socket.messages}
            players={gameState.players}
            myColor={me?.color ?? null}
            onSendChat={socket.sendChat}
            onSendReaction={socket.sendReaction}
          />
        )}

        {gameState.phase === 'finished' && (
          <WinnerModal
            gameState={gameState}
            isHost={isLocal || Boolean(me?.isHost)}
            onPlayAgain={isLocal ? local.playAgainLocal : socket.playAgain}
            onLeave={leaveMatch}
          />
        )}

        <IstoRulesModal open={showIstoRules} onClose={() => setShowIstoRules(false)} />
      </div>
    </StreamRoomProvider>
  );
}

export default App;
