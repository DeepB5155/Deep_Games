import { useEffect, useState } from 'react';
import { COLOR_PALETTE, type PlayerColor } from '@ludo/shared';

interface DiceProps {
  value: number | null;
  rolling: boolean;
  canRoll: boolean;
  turnDeadline: number | null;
  turnDurationMs: number;
  onRoll: () => void;
}

const PIP_POSITIONS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

function useCountdownSeconds(turnDeadline: number | null, turnDurationMs: number): number {
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  useEffect(() => {
    if (!turnDeadline || turnDurationMs <= 0) {
      setSecondsLeft(0);
      return;
    }
    const tick = () => {
      const remaining = Math.max(0, turnDeadline - Date.now());
      setSecondsLeft(Math.ceil(remaining / 1000));
    };
    tick();
    const id = setInterval(tick, 150);
    return () => clearInterval(id);
  }, [turnDeadline, turnDurationMs]);

  return secondsLeft;
}

/**
 * Shared 3D perspective ivory die with crimson pips + countdown badge.
 */
export function Dice({
  value,
  rolling,
  canRoll,
  turnDeadline,
  turnDurationMs,
  onRoll,
}: DiceProps) {
  const secondsLeft = useCountdownSeconds(turnDeadline, turnDurationMs);
  const [spinFace, setSpinFace] = useState<number>(6);

  useEffect(() => {
    if (!rolling) return;
    const id = setInterval(() => {
      setSpinFace((f) => (f % 6) + 1);
    }, 65);
    return () => clearInterval(id);
  }, [rolling]);

  const face = rolling ? spinFace : value ?? 6;
  const pips = PIP_POSITIONS[face] ?? PIP_POSITIONS[6];
  const showTimer = Boolean(turnDeadline && turnDurationMs > 0);

  return (
    <button
      type="button"
      onClick={onRoll}
      disabled={!canRoll || rolling}
      aria-label={rolling ? 'Dice rolling' : canRoll ? 'Tap to roll dice' : `Dice showing ${face}`}
      className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform [perspective:320px] sm:h-12 sm:w-12 sm:rounded-2xl ${canRoll && !rolling
        ? 'animate-dice-hint cursor-pointer hover:scale-110 active:scale-95'
        : 'cursor-default'
        }`}
    >
      <div
        key={rolling ? 'rolling' : `land-${value ?? 'idle'}`}
        className={`relative h-9 w-9 rounded-[9px] border border-[#e5dfd0] bg-gradient-to-br from-[#ffffff] via-[#f7f3e8] to-[#dfd7c5] shadow-[2px_3px_0_#bdb39d,0_6px_12px_rgba(0,0,0,0.45)] sm:h-11 sm:w-11 sm:rounded-[11px] sm:shadow-[3px_4px_0_#bdb39d,0_8px_16px_rgba(0,0,0,0.45)] ${rolling ? 'animate-dice-tumble' : value !== null ? 'animate-dice-land' : ''
          }`}
      >
        <svg viewBox="0 0 100 100" className="h-full w-full">
          {pips.map(([cx, cy], idx) => (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r={face === 1 ? 14 : 9.5}
              fill="#d9383e"
            />
          ))}
        </svg>
      </div>

      {showTimer && (
        <span
          className={`absolute -right-1.5 -top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full border border-[#0b0d16] px-1 text-[10px] font-extrabold text-white shadow ${secondsLeft <= 7 ? 'bg-[#e5484d]' : 'bg-[#e3b34a] text-[#1c1503]'
            }`}
        >
          {secondsLeft}
        </span>
      )}
    </button>
  );
}

const ISTO_SPIN_VALUES = [1, 2, 3, 4, 8];

/**
 * 4 Cowrie Shells (Kodi) roller for Isto (rolls 1, 2, 3, 4, or 8 when all 4 lie upside-down).
 */
export function CowrieShells({
  value,
  rolling,
  canRoll,
  turnDeadline,
  turnDurationMs,
  onRoll,
}: DiceProps) {
  const secondsLeft = useCountdownSeconds(turnDeadline, turnDurationMs);
  const [spinIdx, setSpinIdx] = useState(0);

  useEffect(() => {
    if (!rolling) return;
    const id = setInterval(() => {
      setSpinIdx((i) => (i + 1) % ISTO_SPIN_VALUES.length);
    }, 75);
    return () => clearInterval(id);
  }, [rolling]);

  const shownVal = rolling ? ISTO_SPIN_VALUES[spinIdx] : value ?? 4;
  // 8 = 0 mouths up (all 4 upside-down); 1..4 = that many mouths up
  const mouthsUp = shownVal === 8 ? 0 : Math.min(4, Math.max(0, shownVal));
  const showTimer = Boolean(turnDeadline && turnDurationMs > 0);
  const isBonus = shownVal === 4 || shownVal === 8;

  return (
    <button
      type="button"
      onClick={onRoll}
      disabled={!canRoll || rolling}
      aria-label={
        rolling ? 'Throwing cowrie shells' : canRoll ? 'Tap to throw cowries' : `Cowries showing ${shownVal}`
      }
      className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform sm:h-11 sm:w-11 sm:rounded-2xl ${
        canRoll && !rolling
          ? 'animate-dice-hint cursor-pointer hover:scale-110 active:scale-95'
          : 'cursor-default'
      }`}
    >
      <div
        key={rolling ? 'rolling-kodi' : `land-kodi-${value ?? 'idle'}`}
        className={`relative grid h-9 w-9 grid-cols-2 gap-1 rounded-xl border border-[#e3b34a]/45 bg-gradient-to-br from-[#23293e] to-[#111524] p-1.5 shadow-[0_5px_12px_rgba(0,0,0,0.48)] sm:h-10 sm:w-10 ${
          rolling ? 'animate-dice-tumble' : value !== null ? 'animate-dice-land' : ''
        }`}
      >
        {[0, 1, 2, 3].map((idx) => {
          const isUp = idx < mouthsUp;
          return (
            <span
              key={idx}
              style={{
                transform: idx % 2 === 0 ? 'rotate(-16deg)' : 'rotate(18deg)',
              }}
              className={`relative flex items-center justify-center rounded-full border shadow-sm ${isUp
                ? 'border-[#f3d078] bg-gradient-to-b from-[#fffdf7] to-[#e9dec6]'
                : 'border-[#7c6a4d] bg-gradient-to-b from-[#b49b74] to-[#7a6443]'
                }`}
            >
              {/* Mouth slit if up, smooth shell ridge if upside-down */}
              {isUp ? (
                <span className="h-[68%] w-[2.5px] rounded-full bg-[#3a2818]" />
              ) : (
                <span className="h-[55%] w-[2px] rounded-full bg-[#fff3dc]/35" />
              )}
            </span>
          );
        })}

        {/* Value Pill Bottom-Left */}
        {value !== null && !rolling && (
          <span
            className={`absolute -bottom-1.5 -left-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-[#0b0d16] px-1 text-[9px] font-black shadow ${isBonus ? 'bg-[#e3b34a] text-[#1c1503]' : 'bg-[#eef0f8] text-[#141a2b]'
              }`}
          >
            {shownVal}
          </span>
        )}
      </div>

      {showTimer && (
        <span
          className={`absolute -right-1.5 -top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full border border-[#0b0d16] px-1 text-[10px] font-extrabold text-white shadow ${secondsLeft <= 7 ? 'bg-[#e5484d]' : 'bg-[#e3b34a] text-[#1c1503]'
            }`}
        >
          {secondsLeft}
        </span>
      )}
    </button>
  );
}

interface CommonDiceDockProps {
  activeColor: PlayerColor | null;
  activePlayerName: string;
  isMyTurn: boolean;
  isBotTurn: boolean;
  hasRolled: boolean;
  value: number | null;
  rolling: boolean;
  canRoll: boolean;
  turnDeadline: number | null;
  turnDurationMs: number;
  autoMoveSingle: boolean;
  validTokenCount: number;
  onRoll: () => void;
}

/**
 * One fixed, centered common dice tray below the board for both mobile and laptop.
 */
export function CommonDiceDock({
  activeColor,
  activePlayerName,
  isMyTurn,
  isBotTurn,
  hasRolled,
  value,
  rolling,
  canRoll,
  turnDeadline,
  turnDurationMs,
  autoMoveSingle,
  validTokenCount,
  onRoll,
}: CommonDiceDockProps) {
  const palette = activeColor ? COLOR_PALETTE[activeColor] : null;

  let prompt = 'Waiting...';
  if (isBotTurn) {
    prompt = rolling ? 'Rolling dice...' : `${activePlayerName} is thinking...`;
  } else if (isMyTurn) {
    if (rolling) {
      prompt = 'Rolling...';
    } else if (canRoll) {
      prompt = 'Tap die or press Space to roll';
    } else if (hasRolled) {
      prompt =
        autoMoveSingle && validTokenCount === 1
          ? 'Auto-moving token...'
          : 'Tap a glowing token (or press 1-4)';
    }
  } else if (activeColor) {
    prompt = value !== null ? `Rolled ${value}` : `Waiting for ${activePlayerName}`;
  }

  return (
    <div
      style={{
        borderColor: palette ? palette.hex : 'rgba(255,255,255,0.09)',
        boxShadow: palette ? `0 0 24px -8px ${palette.hex}` : undefined,
      }}
      className="ludo-glass flex w-full max-w-[540px] min-w-0 items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 transition-all"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <span
          style={{ backgroundColor: palette?.hex ?? '#9aa0b5' }}
          className="h-3.5 w-3.5 shrink-0 rounded-full shadow"
        />
        <div className="min-w-0">
          <p className="truncate font-display text-xs font-bold text-[#eef0f8] sm:text-sm">
            {isMyTurn ? 'Your Turn' : activeColor ? `${activePlayerName}'s Turn` : 'Match'}
          </p>
          <p
            style={{ color: canRoll ? '#f3d078' : '#9aa0b5' }}
            className="truncate text-[11px] font-semibold sm:text-xs"
          >
            {prompt}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        {canRoll && !rolling && (
          <button
            type="button"
            onClick={onRoll}
            className="ludo-gold-cta rounded-xl px-3 py-2 text-xs font-bold transition hover:scale-105 active:scale-95"
          >
            Roll
          </button>
        )}
        <Dice
          value={value}
          rolling={rolling}
          canRoll={canRoll}
          turnDeadline={turnDeadline}
          turnDurationMs={turnDurationMs}
          onRoll={onRoll}
        />
      </div>
    </div>
  );
}
