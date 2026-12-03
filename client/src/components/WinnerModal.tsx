import { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { Crown, RotateCcw, Home } from 'lucide-react';
import { COLOR_PALETTE, type GameState } from '@ludo/shared';

interface WinnerModalProps {
  gameState: GameState;
  isHost: boolean;
  onPlayAgain: () => void;
  onLeave: () => void;
}

export function WinnerModal({ gameState, isHost, onPlayAgain, onLeave }: WinnerModalProps) {
  useEffect(() => {
    confetti({
      particleCount: 95,
      spread: 75,
      origin: { y: 0.6 },
    });
  }, []);

  const rankedPlayers = [...gameState.players].sort(
    (a, b) => (a.finishedRank ?? 99) - (b.finishedRank ?? 99)
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="ludo-glass w-full max-w-md rounded-3xl bg-[#161a27]/95 p-6 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#e3b34a]/20 text-[#f3d078]">
          <Crown className="h-8 w-8" />
        </div>
        <h2 className="font-display mt-3 text-2xl font-extrabold text-[#eef0f8]">
          {gameState.gameType === 'isto'
            ? 'Isto'
            : gameState.gameType === 'snakes'
              ? 'Snakes & Ladders'
              : 'Ludo'}{' '}
          Complete!
        </h2>
        <p className="mt-1 text-sm text-[#9aa0b5]">
          Final Standings — {gameState.roomCode === 'LOCAL' ? 'Local Match' : `Room ${gameState.roomCode}`}
        </p>

        <div className="mt-5 space-y-2.5">
          {rankedPlayers.map((p) => {
            const palette = COLOR_PALETTE[p.color];
            return (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#0b0d16]/75 px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <span className="font-display text-lg font-extrabold text-[#f3d078]">
                    #{p.finishedRank ?? '-'}
                  </span>
                  <span
                    style={{ backgroundColor: palette.hex }}
                    className="h-3.5 w-3.5 rounded-full"
                  />
                  <span className="font-semibold text-[#eef0f8]">{p.name}</span>
                </div>
                <span className="text-xs font-semibold uppercase text-[#9aa0b5]">
                  {palette.name}
                </span>
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={onLeave}
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 py-3 text-sm font-semibold text-[#eef0f8] hover:bg-white/10"
          >
            <Home className="h-4 w-4" />
            Leave
          </button>
          {isHost && (
            <button
              type="button"
              onClick={onPlayAgain}
              className="ludo-gold-cta flex flex-1 items-center justify-center gap-2 rounded-2xl py-3 text-sm font-bold"
            >
              <RotateCcw className="h-4 w-4" />
              Play Again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
