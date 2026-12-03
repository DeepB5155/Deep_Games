import { forwardRef, useEffect, useRef, useState } from 'react';
import {
  ParticipantView,
  StreamCall,
  StreamVideo,
  useCallStateHooks,
  type Call,
  type StreamVideoClient,
} from '@stream-io/video-react-sdk';
import { Bot, HeadphoneOff, Headphones, Lock, LockOpen, Mic, MicOff, SwitchCamera, Video, VideoOff, WifiOff, X } from 'lucide-react';
import {
  COLOR_PALETTE,
  getFinishProgress,
  getValidTokenIds,
  type GameState,
  type PlayerColor,
  type PlayerState,
  type ReactionEvent,
} from '@ludo/shared';
import { connectStreamCall, fetchStreamToken } from '../lib/stream';
import { CowrieShells, Dice } from './Dice';

const AVATAR_REACTIONS = ['😂', '😍', '😎', '😭', '👏', '🔥', '👍', '🎉', '😱', '❤️', '😮', '🤣'];

interface MediaState {
  mode: 'loading' | 'stream' | 'mock';
  client: StreamVideoClient | null;
  call: Call | null;
  muteAll: boolean;
  setMuteAll: (v: boolean) => void;
  error: string | null;
}

const EmptyVideoPlaceholder = forwardRef<HTMLDivElement>(function EmptyVideoPlaceholder(
  _props,
  ref
) {
  return <div ref={ref} className="hidden" />;
});

export function useRoomStreamCall(
  roomCode: string | null,
  sessionId: string,
  displayName: string
): MediaState {
  const [mode, setMode] = useState<'loading' | 'stream' | 'mock'>('loading');
  const [client, setClient] = useState<StreamVideoClient | null>(null);
  const [call, setCall] = useState<Call | null>(null);
  const [muteAll, setMuteAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameRef = useRef(displayName);
  nameRef.current = displayName;

  useEffect(() => {
    if (!roomCode) return;
    let active = true;
    let activeCall: Call | null = null;

    const leaveOnUnload = () => {
      if (activeCall) {
        void activeCall.leave().catch(() => {});
      }
    };
    window.addEventListener('pagehide', leaveOnUnload);
    window.addEventListener('beforeunload', leaveOnUnload);

    setMode('loading');
    setError(null);

    (async () => {
      try {
        const info = await fetchStreamToken(sessionId, roomCode);
        if (!active) return;

        if (info.mode === 'mock') {
          setMode('mock');
          return;
        }

        const connected = await connectStreamCall(info, nameRef.current);
        if (!active) {
          await connected.call.leave().catch(() => {});
          return;
        }
        activeCall = connected.call;
        setClient(connected.client);
        setCall(connected.call);
        setMode('stream');
      } catch (err) {
        console.error('[StreamVideo] failed to start call:', err);
        if (active) {
          setError(err instanceof Error ? err.message : 'Video connection failed');
          setMode('mock');
        }
      }
    })();

    return () => {
      active = false;
      window.removeEventListener('pagehide', leaveOnUnload);
      window.removeEventListener('beforeunload', leaveOnUnload);
      setClient(null);
      setCall(null);
      if (activeCall) void activeCall.leave().catch(() => {});
    };
  }, [roomCode, sessionId]);

  return { mode, client, call, muteAll, setMuteAll, error };
}

export function StreamRoomProvider({
  media,
  children,
}: {
  media: MediaState;
  children: React.ReactNode;
}) {
  if (media.mode === 'stream' && media.client && media.call) {
    return (
      <StreamVideo client={media.client}>
        <StreamCall call={media.call}>{children}</StreamCall>
      </StreamVideo>
    );
  }
  return <>{children}</>;
}

export function StreamMediaControls({ media }: { media: MediaState }) {
  if (media.mode === 'stream' && media.client && media.call) {
    return <ActiveStreamControls muteAll={media.muteAll} setMuteAll={media.setMuteAll} />;
  }

  return (
    <div className="ludo-glass flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs text-[#9aa0b5]">
      <span className={`inline-block h-2 w-2 rounded-full ${media.error ? 'bg-[#e5484d]' : 'bg-[#e3b34a]'}`} />
      <span className="hidden sm:inline">
        {media.mode === 'loading'
          ? 'Connecting video...'
          : media.error
            ? `Video: ${media.error}`
            : 'Video ready'}
      </span>
    </div>
  );
}

function ActiveStreamControls({
  muteAll,
  setMuteAll,
}: {
  muteAll: boolean;
  setMuteAll: (v: boolean) => void;
}) {
  const { useMicrophoneState, useCameraState } = useCallStateHooks();
  const { microphone, isMute: micMuted } = useMicrophoneState();
  const { camera, isMute: camMuted } = useCameraState();

  return (
    <div className="flex items-center gap-0.5 sm:gap-1">
      <button
        type="button"
        onClick={() => void microphone.toggle().catch(() => {})}
        className={`flex h-8 w-8 items-center justify-center rounded-xl transition sm:h-9 sm:w-9 ${
          micMuted
            ? 'bg-[#e5484d]/20 text-[#f2555a]'
            : 'bg-[#30a46c]/20 text-[#4cc38a]'
        }`}
        title={micMuted ? 'Unmute Mic' : 'Mute Mic'}
      >
        {micMuted ? <MicOff className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> : <Mic className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
      </button>

      <button
        type="button"
        onClick={() => void camera.toggle().catch(() => {})}
        className={`flex h-8 w-8 items-center justify-center rounded-xl transition sm:h-9 sm:w-9 ${
          camMuted
            ? 'bg-[#e5484d]/20 text-[#f2555a]'
            : 'bg-sky-500/20 text-sky-300'
        }`}
        title={camMuted ? 'Turn Camera On' : 'Turn Camera Off'}
      >
        {camMuted ? <VideoOff className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> : <Video className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
      </button>

      {!camMuted && (
        <button
          type="button"
          onClick={() => void camera.flip().catch(() => {})}
          className="flex h-8 w-8 items-center justify-center rounded-xl text-[#9aa0b5] transition hover:bg-white/10 hover:text-white sm:h-9 sm:w-9"
          title="Flip Front/Back Camera"
        >
          <SwitchCamera className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        </button>
      )}

      <button
        type="button"
        onClick={() => setMuteAll(!muteAll)}
        className={`flex h-8 w-8 items-center justify-center rounded-xl transition sm:h-9 sm:w-9 ${
          muteAll ? 'bg-[#e3b34a]/25 text-[#f3d078]' : 'text-[#9aa0b5] hover:bg-white/10'
        }`}
        title={muteAll ? 'Unmute Call Voices' : 'Mute Call Voices'}
      >
        {muteAll ? (
          <HeadphoneOff className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        ) : (
          <Headphones className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        )}
      </button>
    </div>
  );
}

interface SpeechBubble {
  id: string;
  text: string;
}

interface PlayerHudRowProps {
  gameState: GameState;
  position: 'top' | 'bottom';
  myId: string | null;
  myColor: PlayerColor | null;
  rollingDice: boolean;
  canRoll: boolean;
  reactions: ReactionEvent[];
  speechBubbles?: Partial<Record<PlayerColor, SpeechBubble>>;
  activePickerColor?: PlayerColor | null;
  onTogglePicker?: (color: PlayerColor | null) => void;
  media: MediaState;
  isLocal: boolean;
  onRollDice: () => void;
  onSelectRoll?: (index: number) => void;
  onSendReaction?: (emoji: string, targetColor?: PlayerColor) => void;
}

/**
 * Renders top (Red & Green) or bottom (Blue & Yellow) HUD cards directly aligned
 * to their board corners, embedding Stream Video + 3D Dice + avatar reaction popovers.
 */
export function PlayerHudRow({
  gameState,
  position,
  myId,
  myColor,
  rollingDice,
  canRoll,
  reactions,
  speechBubbles,
  activePickerColor = null,
  onTogglePicker,
  media,
  isLocal,
  onRollDice,
  onSelectRoll,
  onSendReaction,
}: PlayerHudRowProps) {
  const seatColors: PlayerColor[] =
    position === 'top' ? ['red', 'green'] : ['blue', 'yellow'];

  const visiblePlayers = seatColors
    .map((c) => gameState.players.find((p) => p.color === c))
    .filter((p): p is PlayerState => Boolean(p));

  if (visiblePlayers.length === 0) return null;

  if (media.mode === 'stream' && media.client && media.call) {
    return (
      <StreamHudList
        players={visiblePlayers}
        position={position}
        gameState={gameState}
        myId={myId}
        myColor={myColor}
        rollingDice={rollingDice}
        canRoll={canRoll}
        reactions={reactions}
        speechBubbles={speechBubbles}
        activePickerColor={activePickerColor}
        onTogglePicker={onTogglePicker}
        muteAll={media.muteAll}
        isLocal={isLocal}
        onRollDice={onRollDice}
        onSelectRoll={onSelectRoll}
        onSendReaction={onSendReaction}
      />
    );
  }

  return (
    <div
      className={`grid w-full max-w-[540px] gap-2 sm:gap-2.5 ${
        visiblePlayers.length === 1 ? 'grid-cols-1 max-w-[280px]' : 'grid-cols-2'
      }`}
    >
      {visiblePlayers.map((player) => (
        <PlayerHudCard
          key={player.id}
          player={player}
          position={position}
          isSingleInRow={visiblePlayers.length === 1}
          gameState={gameState}
          isMe={player.id === myId}
          myColor={myColor}
          rollingDice={rollingDice}
          canRoll={canRoll}
          reactions={reactions.filter((r) => (r.targetColor ?? r.senderColor) === player.color)}
          speechBubble={speechBubbles?.[player.color]}
          pickerOpen={activePickerColor === player.color}
          onTogglePicker={onTogglePicker}
          isLocal={isLocal}
          onRollDice={onRollDice}
          onSelectRoll={onSelectRoll}
          onSendReaction={onSendReaction}
        />
      ))}
    </div>
  );
}

function StreamHudList({
  players,
  position,
  gameState,
  myId,
  myColor,
  rollingDice,
  canRoll,
  reactions,
  speechBubbles,
  activePickerColor,
  onTogglePicker,
  muteAll,
  isLocal,
  onRollDice,
  onSelectRoll,
  onSendReaction,
}: {
  players: PlayerState[];
  position: 'top' | 'bottom';
  gameState: GameState;
  myId: string | null;
  myColor: PlayerColor | null;
  rollingDice: boolean;
  canRoll: boolean;
  reactions: ReactionEvent[];
  speechBubbles?: Partial<Record<PlayerColor, SpeechBubble>>;
  activePickerColor: PlayerColor | null;
  onTogglePicker?: (color: PlayerColor | null) => void;
  muteAll: boolean;
  isLocal: boolean;
  onRollDice: () => void;
  onSelectRoll?: (index: number) => void;
  onSendReaction?: (emoji: string, targetColor?: PlayerColor) => void;
}) {
  const { useParticipants } = useCallStateHooks();
  const participants = useParticipants();

  return (
    <div
      className={`grid w-full max-w-[540px] gap-2 sm:gap-2.5 ${
        players.length === 1 ? 'grid-cols-1 max-w-[280px]' : 'grid-cols-2'
      }`}
    >
      {players.map((player) => {
        const participant = participants.find((pt) => pt.userId === player.sessionId);
        return (
          <PlayerHudCard
            key={player.id}
            player={player}
            position={position}
            isSingleInRow={players.length === 1}
            gameState={gameState}
            isMe={player.id === myId}
            myColor={myColor}
            rollingDice={rollingDice}
            canRoll={canRoll}
            reactions={reactions.filter((r) => (r.targetColor ?? r.senderColor) === player.color)}
            speechBubble={speechBubbles?.[player.color]}
            pickerOpen={activePickerColor === player.color}
            onTogglePicker={onTogglePicker}
            isLocal={isLocal}
            onRollDice={onRollDice}
            onSelectRoll={onSelectRoll}
            onSendReaction={onSendReaction}
          >
            {participant && !player.isBot && (
              <div className="absolute inset-0">
                <ParticipantView
                  participant={participant}
                  muteAudio={muteAll || player.id === myId}
                  ParticipantViewUI={null}
                  VideoPlaceholder={EmptyVideoPlaceholder}
                />
              </div>
            )}
          </PlayerHudCard>
        );
      })}
    </div>
  );
}

function PlayerHudCard({
  player,
  position,
  isSingleInRow,
  gameState,
  isMe,
  myColor,
  rollingDice,
  canRoll,
  reactions,
  speechBubble,
  pickerOpen,
  onTogglePicker,
  isLocal,
  onRollDice,
  onSelectRoll,
  onSendReaction,
  children,
}: {
  player: PlayerState;
  position: 'top' | 'bottom';
  isSingleInRow: boolean;
  gameState: GameState;
  isMe: boolean;
  myColor: PlayerColor | null;
  rollingDice: boolean;
  canRoll: boolean;
  reactions: ReactionEvent[];
  speechBubble?: SpeechBubble;
  pickerOpen: boolean;
  onTogglePicker?: (color: PlayerColor | null) => void;
  isLocal: boolean;
  onRollDice: () => void;
  onSelectRoll?: (index: number) => void;
  onSendReaction?: (emoji: string, targetColor?: PlayerColor) => void;
  children?: React.ReactNode;
}) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const palette = COLOR_PALETTE[player.color];
  const isTurn = gameState.phase === 'playing' && gameState.currentTurnColor === player.color;
  const canReact = !isLocal && Boolean(onSendReaction) && player.color !== myColor;
  const isRightSide = !isSingleInRow && (player.color === 'green' || player.color === 'yellow');

  useEffect(() => {
    if (!pickerOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) {
        onTogglePicker?.(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onTogglePicker?.(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [pickerOpen, onTogglePicker]);

  return (
    <div ref={cardRef} className="relative min-w-0">
      {/* Turn Indicator Chevron toward Board */}
      {isTurn && (
        <span
          style={{ color: palette.hex }}
          className={`pointer-events-none absolute left-1/2 -translate-x-1/2 text-xs font-black ${
            position === 'bottom' ? '-top-3.5' : '-bottom-3.5'
          }`}
        >
          {position === 'bottom' ? '▲' : '▼'}
        </span>
      )}

      <div
        onClick={() => canReact && onTogglePicker?.(player.color)}
        style={{
          borderColor: isTurn ? palette.hex : 'rgba(255,255,255,0.09)',
          boxShadow: isTurn ? `0 0 22px -6px ${palette.hex}` : '0 8px 24px rgba(0,0,0,0.38)',
        }}
        className={`relative flex h-[92px] min-w-0 items-stretch gap-1.5 rounded-2xl border bg-[#161a27]/90 p-1.5 backdrop-blur-md transition-all sm:h-[104px] sm:gap-2 sm:p-2 ${
          canReact ? 'cursor-pointer hover:bg-[#1d2233]' : ''
        }`}
      >
        {/* Uniform Near-Square / 4:3 Video Frame (no black bars on phone or laptop) */}
        <div
          style={{ borderColor: `${palette.hex}66` }}
          className="relative h-full w-[96px] shrink-0 overflow-hidden rounded-xl border bg-[#0b0d16] sm:w-[136px]"
        >
          {/* Fallback Avatar Background */}
          <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950">
            <div
              style={{ backgroundColor: palette.hex }}
              className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-black text-white shadow sm:h-11 sm:w-11 sm:text-sm"
            >
              {player.isBot ? (
                <Bot className="h-4 w-4 sm:h-5 sm:w-5" />
              ) : (
                player.name.slice(0, 2).toUpperCase()
              )}
            </div>
          </div>

          {/* Live Stream Video Feed */}
          {children}

          {/* Top-Right Disconnect / Rank Badges */}
          {(!player.isConnected && !player.isBot) || player.finishedRank !== null ? (
            <div className="pointer-events-none absolute right-1 top-1 z-10 flex items-center gap-1">
              {!player.isConnected && !player.isBot && (
                <span
                  className="rounded bg-[#e5484d] p-0.5 text-white shadow"
                  title="Disconnected"
                >
                  <WifiOff className="h-2.5 w-2.5" />
                </span>
              )}
              {player.finishedRank !== null && (
                <span className="rounded bg-[#e3b34a] px-1.5 py-0.5 text-[9px] font-black text-[#1c1503] shadow">
                  #{player.finishedRank}
                </span>
              )}
            </div>
          ) : null}

          {/* Only overlay name/dots on video during active turn (when right slot holds the Die/Cowries) */}
          {isTurn && (
            <>
              {(isMe && !isLocal) || player.isBot || (gameState.gameType === 'isto' && gameState.phase === 'playing') ? (
                <div className="pointer-events-none absolute left-1 top-1 z-10 flex flex-wrap items-center gap-0.5">
                  {isMe && !isLocal && (
                    <span className="rounded bg-[#e5484d]/85 px-1.5 py-0.5 text-[8px] font-extrabold uppercase text-white shadow">
                      YOU
                    </span>
                  )}
                  {player.isBot && (
                    <span className="rounded bg-indigo-600/85 px-1.5 py-0.5 text-[8px] font-extrabold uppercase text-white shadow">
                      BOT
                    </span>
                  )}
                  {gameState.gameType === 'isto' && gameState.phase === 'playing' && (
                    <span
                      title={
                        player.hasCaptured
                          ? 'Inner circle open'
                          : 'Cut 1 opponent to open inner circle'
                      }
                      className={`inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[8px] font-extrabold uppercase shadow ${
                        player.hasCaptured
                          ? 'bg-[#30a46c]/90 text-white'
                          : 'bg-black/70 text-[#d0d5e6]'
                      }`}
                    >
                      {player.hasCaptured ? (
                        <LockOpen className="h-2.5 w-2.5" />
                      ) : (
                        <Lock className="h-2.5 w-2.5" />
                      )}
                      {player.hasCaptured ? 'Open' : 'Cut 1'}
                    </span>
                  )}
                </div>
              ) : null}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-center justify-between gap-1 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-1.5 pb-1 pt-3">
                <span className="truncate text-[10px] font-bold text-white drop-shadow sm:text-xs">
                  {player.name}
                </span>
                {gameState.gameType === 'snakes' ? (
                  <span className="shrink-0 rounded bg-black/70 px-1 py-0.5 text-[9px] font-extrabold text-[#f3d078]">
                    {player.tokens[0]?.progress ?? 1}/100
                  </span>
                ) : (
                  <div className="flex shrink-0 items-center gap-0.5">
                    {player.tokens.map((t) => {
                      const homeProg = getFinishProgress(gameState.gameType ?? 'ludo');
                      const isDeployed =
                        gameState.gameType === 'isto' ? t.progress > 0 : t.progress >= 0;
                      return (
                        <span
                          key={t.id}
                          style={{
                            backgroundColor:
                              t.progress === homeProg
                                ? palette.hex
                                : isDeployed
                                  ? `${palette.hex}99`
                                  : 'rgba(255,255,255,0.28)',
                          }}
                          className="h-1.5 w-1.5 rounded-full"
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Right Column: Active Turn Roller OR Player Name/Badges/Dots when waiting */}
        {isTurn ? (
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5"
          >
            {gameState.gameType === 'isto' ? (
              <CowrieShells
                value={
                  gameState.pendingRolls && gameState.pendingRolls.length > 0
                    ? gameState.pendingRolls[gameState.pendingRolls.length - 1]
                    : gameState.diceValue
                }
                rolling={rollingDice}
                canRoll={canRoll && !player.isBot}
                turnDeadline={gameState.turnDeadline}
                turnDurationMs={gameState.turnDurationMs}
                onRoll={onRollDice}
              />
            ) : (
              <Dice
                value={gameState.diceValue}
                rolling={rollingDice}
                canRoll={canRoll && !player.isBot}
                turnDeadline={gameState.turnDeadline}
                turnDurationMs={gameState.turnDurationMs}
                onRoll={onRollDice}
              />
            )}

            {gameState.gameType === 'isto' && (gameState.pendingRolls?.length ?? 0) > 0 ? (
              <div className="flex max-w-full flex-wrap items-center justify-center gap-0.5">
                {gameState.pendingRolls!.map((val, idx) => {
                  const isSelected = idx === gameState.selectedRollIndex;
                  const canControlChips = isMe && !player.isBot && !rollingDice;
                  const isUsable = getValidTokenIds(player, val, 'isto').length > 0;
                  return (
                    <button
                      key={`${idx}-${val}`}
                      type="button"
                      disabled={!canControlChips || !isUsable}
                      onClick={() => canControlChips && isUsable && onSelectRoll?.(idx)}
                      title={isUsable ? `Move ${val}` : `No move for ${val}`}
                      className={`flex h-[17px] min-w-[17px] items-center justify-center rounded px-1 font-display text-[10px] font-black leading-none transition ${
                        isSelected && isUsable
                          ? 'bg-[#e3b34a] text-[#1c1503] shadow-[0_0_8px_rgba(227,179,74,0.6)]'
                          : isUsable && canControlChips
                            ? 'cursor-pointer border border-white/25 bg-white/15 text-[#eef0f8] hover:border-[#e3b34a]'
                            : isUsable
                              ? 'border border-white/15 bg-white/10 text-[#eef0f8]'
                              : 'cursor-not-allowed bg-white/5 text-[#7f87a0] opacity-40 line-through'
                      }`}
                    >
                      {val}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span
                style={{ color: canRoll ? '#f3d078' : palette.hex }}
                className="text-[9px] font-extrabold uppercase tracking-wide"
              >
                {player.isBot
                  ? 'Bot'
                  : canRoll
                    ? 'Roll!'
                    : gameState.hasRolled
                      ? 'Move!'
                      : 'Turn'}
              </span>
            )}
          </div>
        ) : (
          <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-0.5">
            <div className="flex flex-wrap items-center gap-1">
              {isMe && !isLocal && (
                <span className="shrink-0 rounded bg-[#e5484d]/20 px-1 py-0.5 text-[8px] font-extrabold uppercase text-[#f2555a]">
                  YOU
                </span>
              )}
              {player.isBot && (
                <span className="shrink-0 rounded bg-indigo-500/20 px-1 py-0.5 text-[8px] font-extrabold uppercase text-indigo-300">
                  BOT
                </span>
              )}
              {gameState.gameType === 'isto' && gameState.phase === 'playing' && (
                <span
                  title={
                    player.hasCaptured
                      ? 'Inner circle open'
                      : 'Cut 1 opponent to open inner circle'
                  }
                  className={`inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-0.5 text-[8px] font-extrabold uppercase ${
                    player.hasCaptured
                      ? 'bg-[#30a46c]/25 text-[#4cc38a]'
                      : 'bg-white/10 text-[#9aa0b5]'
                  }`}
                >
                  {player.hasCaptured ? (
                    <LockOpen className="h-2.5 w-2.5" />
                  ) : (
                    <Lock className="h-2.5 w-2.5" />
                  )}
                  {player.hasCaptured ? 'Open' : 'Cut 1'}
                </span>
              )}
            </div>
            <span className="truncate text-[11px] font-bold text-[#eef0f8] sm:text-xs">
              {player.name}
            </span>
            {gameState.gameType === 'snakes' ? (
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-extrabold text-[#f3d078]">
                  Sq {player.tokens[0]?.progress ?? 1}
                </span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                  <div
                    style={{
                      width: `${Math.min(100, player.tokens[0]?.progress ?? 1)}%`,
                      backgroundColor: palette.hex,
                    }}
                    className="h-full rounded-full transition-all"
                  />
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-1">
                {player.tokens.map((t) => {
                  const homeProg = getFinishProgress(gameState.gameType ?? 'ludo');
                  const isDeployed =
                    gameState.gameType === 'isto' ? t.progress > 0 : t.progress >= 0;
                  return (
                    <span
                      key={t.id}
                      style={{
                        backgroundColor:
                          t.progress === homeProg
                            ? palette.hex
                            : isDeployed
                              ? `${palette.hex}99`
                              : 'rgba(255,255,255,0.2)',
                      }}
                      className="h-1.5 w-1.5 rounded-full sm:h-2 sm:w-2"
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Floating Reactions / Throwables */}
        {reactions.map((r) => (
          <span
            key={r.id}
            className={`pointer-events-none absolute left-1/2 z-30 -translate-x-1/2 drop-shadow-lg ${
              r.targetColor
                ? 'animate-throwable-pop top-1/2 -translate-y-1/2 text-4xl'
                : 'animate-float-up bottom-4 text-3xl'
            }`}
          >
            {r.emoji}
          </span>
        ))}
      </div>

      {/* Live Speech Bubble on Incoming Chat / Quick Taunt */}
      {speechBubble && (
        <div
          key={speechBubble.id}
          style={{ borderColor: palette.hex }}
          className={`animate-bubble-pop pointer-events-none absolute z-40 max-w-[180px] rounded-2xl border bg-[#121521]/95 px-2.5 py-1.5 text-[11px] font-semibold text-[#eef0f8] shadow-[0_10px_25px_rgba(0,0,0,0.65)] sm:max-w-[230px] sm:text-xs ${
            isRightSide ? 'right-2' : 'left-2'
          } ${position === 'top' ? 'top-full mt-1.5' : 'bottom-full mb-1.5'}`}
        >
          <p className="line-clamp-2 leading-snug">{speechBubble.text}</p>
        </div>
      )}

      {/* Opponent Avatar 4x3 Reaction Picker */}
      {pickerOpen && canReact && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`absolute z-40 w-48 max-w-[calc(100vw-24px)] rounded-2xl border border-white/15 bg-[#121521]/95 p-2.5 shadow-[0_18px_40px_rgba(0,0,0,0.78)] backdrop-blur-xl ${
            isSingleInRow
              ? 'left-1/2 -translate-x-1/2'
              : isRightSide
                ? 'right-0'
                : 'left-0'
          } ${position === 'top' ? 'top-full mt-2' : 'bottom-full mb-2'}`}
        >
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <p className="truncate text-[10px] font-bold uppercase tracking-wider text-[#9aa0b5]">
              React to {player.name}
            </p>
            <button
              type="button"
              onClick={() => onTogglePicker?.(null)}
              className="rounded p-0.5 text-[#9aa0b5] hover:bg-white/10 hover:text-white"
              aria-label="Close reactions"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {AVATAR_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  onSendReaction?.(emoji, player.color);
                  onTogglePicker?.(null);
                }}
                className="rounded-lg py-1 text-xl transition hover:scale-120 hover:bg-white/10 active:scale-95"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
