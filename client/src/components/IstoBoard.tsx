import {
  COLOR_PALETTE,
  ISTO_FINISH_PROGRESS,
  ISTO_SAFE_OUTER_INDICES,
  getIstoOuterIndex,
  getIstoTokenCoord,
  type GameState,
  type PlayerColor,
  type TokenState,
} from '@ludo/shared';
import {
  getIstoRotationSteps,
  rotateArrowGlyph,
  rotateCoord,
  rotateSvgPoint,
} from '../lib/perspective';

interface IstoBoardProps {
  gameState: GameState;
  myColor: PlayerColor | null;
  perspectiveColor?: PlayerColor | null;
  animatingToken: { color: PlayerColor; tokenId: number; progress: number; hopKey: number } | null;
  captureEffect: { row: number; col: number; color: PlayerColor; key: number } | null;
  homeEffect: { color: PlayerColor; key: number } | null;
  onMoveToken: (tokenId: number) => void;
}

const SEAT_COLORS: Record<PlayerColor, { main: string; rim: string }> = {
  red: { main: '#df4a4f', rim: '#a82c31' },
  green: { main: '#30a46c', rim: '#1d754a' },
  yellow: { main: '#e3a52d', rim: '#a57111' },
  blue: { main: '#3c77e6', rim: '#2350ab' },
};

const START_HOUSES: { color: PlayerColor; row: number; col: number; arrow: string }[] = [
  { color: 'red', row: 4, col: 2, arrow: '→' },
  { color: 'blue', row: 2, col: 4, arrow: '↑' },
  { color: 'yellow', row: 0, col: 2, arrow: '←' },
  { color: 'green', row: 2, col: 0, arrow: '↓' },
];

const ENTRY_TURNS: { color: PlayerColor; row: number; col: number; arrow: string }[] = [
  { color: 'red', row: 4, col: 1, arrow: '↑' },
  { color: 'blue', row: 3, col: 4, arrow: '←' },
  { color: 'yellow', row: 0, col: 3, arrow: '↓' },
  { color: 'green', row: 1, col: 0, arrow: '→' },
];

const ISTO_CENTER_TRIANGLES: { color: PlayerColor; pts: [number, number][] }[] = [
  { color: 'yellow', pts: [[2, 2], [3, 2], [2.5, 2.5]] },
  { color: 'blue', pts: [[3, 2], [3, 3], [2.5, 2.5]] },
  { color: 'red', pts: [[2, 3], [3, 3], [2.5, 2.5]] },
  { color: 'green', pts: [[2, 2], [2, 3], [2.5, 2.5]] },
];

export function IstoBoard({
  gameState,
  myColor,
  perspectiveColor,
  animatingToken,
  captureEffect,
  homeEffect,
  onMoveToken,
}: IstoBoardProps) {
  const rotSteps = getIstoRotationSteps(perspectiveColor ?? myColor ?? 'red');
  const toView = (coord: { row: number; col: number }) => rotateCoord(coord, 5, rotSteps);

  const isMyTurn =
    gameState.phase === 'playing' &&
    myColor !== null &&
    gameState.currentTurnColor === myColor &&
    gameState.hasRolled;

  const allTokens: { token: TokenState; effectiveProgress: number; hopKey: number }[] = [];
  for (const player of gameState.players) {
    for (const token of player.tokens) {
      const isAnim =
        animatingToken &&
        animatingToken.color === token.color &&
        animatingToken.tokenId === token.id;
      allTokens.push({
        token,
        effectiveProgress: isAnim ? animatingToken.progress : token.progress,
        hopKey: isAnim ? animatingToken.hopKey : 0,
      });
    }
  }

  const coordGroups = new Map<string, typeof allTokens>();
  for (const item of allTokens) {
    const coord = getIstoTokenCoord(item.token.color, item.effectiveProgress);
    const key = `${coord.row.toFixed(2)},${coord.col.toFixed(2)}`;
    const group = coordGroups.get(key) ?? [];
    group.push(item);
    coordGroups.set(key, group);
  }

  // Detect Safe Pairs (2+ same-color stationary kukdi stacked on a non-X, non-home square)
  const safePairSquares = new Map<string, { coord: { row: number; col: number }; colors: PlayerColor[] }>();
  for (const [key, group] of coordGroups.entries()) {
    const colorCounts = new Map<PlayerColor, number>();
    for (const item of group) {
      if (item.hopKey > 0) continue;
      if (item.effectiveProgress <= 0 || item.effectiveProgress >= ISTO_FINISH_PROGRESS) continue;
      const outerIdx = getIstoOuterIndex(item.token.color, item.effectiveProgress);
      if (outerIdx !== null && ISTO_SAFE_OUTER_INDICES.has(outerIdx)) continue;
      colorCounts.set(item.token.color, (colorCounts.get(item.token.color) ?? 0) + 1);
    }
    const safeColors = Array.from(colorCounts.entries())
      .filter(([, count]) => count >= 2)
      .map(([color]) => color);
    if (safeColors.length > 0) {
      const sample = group[0];
      const rawCoord = getIstoTokenCoord(sample.token.color, sample.effectiveProgress);
      safePairSquares.set(key, { coord: toView(rawCoord), colors: safeColors });
    }
  }

  const allCells: { row: number; col: number }[] = [];
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 5; col++) {
      allCells.push({ row, col });
    }
  }

  const cellBg = '#141a2b';
  const innerBg = '#1a2238';
  const cellStroke = '#2b3759';

  const rotatedCapture = captureEffect ? toView(captureEffect) : null;

  return (
    <div
      key={captureEffect ? `shake-${captureEffect.key}` : 'isto-board-steady'}
      className={`relative aspect-square w-full max-w-[500px] select-none rounded-2xl border-2 border-[#e3b34a]/55 bg-[#1a1d17] p-[7px] shadow-[0_24px_50px_rgba(0,0,0,0.6)] ${
        captureEffect ? 'animate-board-shake' : ''
      }`}
    >
      {/* 4 Metallic Gold Corner Pin Dots */}
      <span className="pointer-events-none absolute left-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#f3d078] shadow" />
      <span className="pointer-events-none absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#f3d078] shadow" />
      <span className="pointer-events-none absolute bottom-1.5 left-1.5 h-1.5 w-1.5 rounded-full bg-[#f3d078] shadow" />
      <span className="pointer-events-none absolute bottom-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#f3d078] shadow" />

      <div className="relative h-full w-full overflow-hidden rounded-xl border border-[#e3b34a]/45">
        <svg viewBox="0 0 5 5" className="block h-full w-full">
          <rect x="0" y="0" width="5" height="5" fill={cellBg} />

          {/* 5x5 Squares */}
          {allCells.map(({ row, col }) => {
            const isCenter = row === 2 && col === 2;
            const isInnerRing =
              !isCenter && row >= 1 && row <= 3 && col >= 1 && col <= 3;
            const startHouse = START_HOUSES.find((h) => h.row === row && h.col === col);
            const entryTurn = ENTRY_TURNS.find((e) => e.row === row && e.col === col);
            const activeSeat = startHouse
              ? gameState.players.find((p) => p.color === startHouse.color)
              : undefined;
            const isTurnHouse =
              startHouse &&
              gameState.phase === 'playing' &&
              gameState.currentTurnColor === startHouse.color;

            if (isCenter) return null;

            const vCell = toView({ row, col });
            const baseArrowX =
              startHouse?.row === 4 ? col + 0.84 : startHouse?.row === 0 ? col + 0.16 : col + 0.5;
            const baseArrowY =
              startHouse?.col === 4 ? row + 0.22 : startHouse?.col === 0 ? row + 0.84 : row + 0.22;
            const arrowPos = rotateSvgPoint(baseArrowX, baseArrowY, 5, rotSteps);

            return (
              <g key={`${row}-${col}`}>
                <rect
                  x={vCell.col}
                  y={vCell.row}
                  width="1"
                  height="1"
                  fill={
                    startHouse
                      ? SEAT_COLORS[startHouse.color].main
                      : isInnerRing
                        ? innerBg
                        : cellBg
                  }
                  fillOpacity={startHouse ? (activeSeat ? 0.34 : 0.14) : 1}
                  stroke={isTurnHouse ? '#f3d078' : cellStroke}
                  strokeWidth={isTurnHouse ? '0.05' : '0.025'}
                />

                {/* Authentic Crossed X Lines on 4 Safe Outer Start Squares */}
                {startHouse && (
                  <g
                    stroke={SEAT_COLORS[startHouse.color].main}
                    strokeOpacity={activeSeat ? 0.72 : 0.35}
                    strokeWidth="0.032"
                  >
                    <line
                      x1={vCell.col + 0.08}
                      y1={vCell.row + 0.08}
                      x2={vCell.col + 0.92}
                      y2={vCell.row + 0.92}
                    />
                    <line
                      x1={vCell.col + 0.92}
                      y1={vCell.row + 0.08}
                      x2={vCell.col + 0.08}
                      y2={vCell.row + 0.92}
                    />
                    <text
                      x={arrowPos.x}
                      y={arrowPos.y}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="0.2"
                      fontWeight="700"
                      fill="#f3d078"
                      stroke="none"
                      opacity="0.85"
                    >
                      {rotateArrowGlyph(startHouse.arrow, rotSteps)}
                    </text>
                  </g>
                )}

                {/* Inner Ring Entry Arrows (where a player turns inward after outer loop) */}
                {entryTurn && (() => {
                  const entryPlayer = gameState.players.find((p) => p.color === entryTurn.color);
                  const isUnlocked = Boolean(entryPlayer?.hasCaptured);
                  return (
                    <g>
                      <text
                        x={vCell.col + 0.5}
                        y={vCell.row + 0.58}
                        textAnchor="middle"
                        fontSize="0.25"
                        fontWeight="800"
                        fill={isUnlocked ? '#4cc38a' : SEAT_COLORS[entryTurn.color].main}
                        fillOpacity={entryPlayer ? (isUnlocked ? 0.95 : 0.35) : 0.2}
                      >
                        {rotateArrowGlyph(entryTurn.arrow, rotSteps)}
                      </text>
                      {entryPlayer && gameState.phase === 'playing' && (
                        <text
                          x={vCell.col + 0.82}
                          y={vCell.row + 0.23}
                          textAnchor="middle"
                          fontSize="0.17"
                        >
                          {isUnlocked ? '🔓' : '🔒'}
                        </text>
                      )}
                    </g>
                  );
                })()}
              </g>
            );
          })}

          {/* Subtle Inner 3x3 Loop Frame */}
          <rect
            x="1"
            y="1"
            width="3"
            height="3"
            fill="none"
            stroke="#e3b34a"
            strokeOpacity="0.42"
            strokeWidth="0.03"
          />

          {/* Center (2, 2) Home Square with 4 Seat Triangles + Crossed X Gold Finish Star */}
          <g stroke="#1a1d17" strokeWidth="0.025">
            {ISTO_CENTER_TRIANGLES.map(({ color, pts }) => {
              const pointsAttr = pts
                .map(([px, py]) => {
                  const rp = rotateSvgPoint(px, py, 5, rotSteps);
                  return `${rp.x},${rp.y}`;
                })
                .join(' ');
              return (
                <polygon
                  key={color}
                  points={pointsAttr}
                  fill={SEAT_COLORS[color].main}
                  fillOpacity="0.9"
                />
              );
            })}
          </g>
          <rect
            x="2"
            y="2"
            width="1"
            height="1"
            fill="none"
            stroke="#f3d078"
            strokeWidth="0.035"
          />
          <circle
            cx="2.5"
            cy="2.5"
            r="0.22"
            fill={homeEffect ? '#fef08a' : '#f7f3e8'}
            stroke="#e3b34a"
            strokeWidth="0.035"
          />
          <circle cx="2.5" cy="2.5" r="0.16" fill="#e3b34a" />
          <text x="2.5" y="2.57" textAnchor="middle" fontSize="0.2" fill="#ffffff">
            ★
          </text>
        </svg>

        {/* Capture Burst Effect */}
        {rotatedCapture && captureEffect && (
          <span
            key={captureEffect.key}
            style={{
              left: `${((rotatedCapture.col + 0.5) / 5) * 100}%`,
              top: `${((rotatedCapture.row + 0.5) / 5) * 100}%`,
              borderColor: COLOR_PALETTE[captureEffect.color].hex,
            }}
            className="animate-capture-ring pointer-events-none absolute z-35 h-12 w-12 rounded-full border-4 bg-[#f3d078]/35"
          />
        )}

        {/* Safe Pair (Jodi) Shield Badges */}
        {Array.from(safePairSquares.entries()).map(([key, { coord, colors }]) => (
          <div
            key={`pair-${key}`}
            style={{
              left: `${((coord.col + 0.88) / 5) * 100}%`,
              top: `${((coord.row + 0.14) / 5) * 100}%`,
            }}
            title="Safe Pair (Jodi) — cannot be cut"
            className="pointer-events-none absolute z-35 flex -translate-x-1/2 -translate-y-1/2 items-center gap-0.5 rounded-full border border-[#e3b34a]/75 bg-[#0b0d16]/90 px-1 py-0.5 shadow"
          >
            {colors.map((c) => (
              <span
                key={c}
                style={{ backgroundColor: SEAT_COLORS[c].main }}
                className="h-1.5 w-1.5 rounded-full"
              />
            ))}
            <span className="text-[8px] leading-none font-extrabold text-[#f3d078]">🛡</span>
          </div>
        ))}

        {/* Glossy 3D Orb Pawns */}
        <div className="pointer-events-none absolute inset-0">
          {allTokens.map(({ token, effectiveProgress, hopKey }) => {
            const rawCoord = getIstoTokenCoord(token.color, effectiveProgress);
            const coord = toView(rawCoord);
            const key = `${rawCoord.row.toFixed(2)},${rawCoord.col.toFixed(2)}`;
            const group = coordGroups.get(key) ?? [];
            const indexInGroup = group.findIndex(
              (g) => g.token.color === token.color && g.token.id === token.id
            );
            const count = group.length;

            let offsetX = 0;
            let offsetY = 0;
            if (count > 1) {
              const angle = (indexInGroup / count) * Math.PI * 2 - Math.PI / 4;
              const spread = count === 2 ? 3.2 : 3.8;
              offsetX = Math.cos(angle) * spread;
              offsetY = Math.sin(angle) * spread;
            }

            const isAnimatingThis =
              animatingToken !== null &&
              animatingToken.color === token.color &&
              animatingToken.tokenId === token.id;

            const isMovable =
              !animatingToken &&
              isMyTurn &&
              token.color === myColor &&
              gameState.validTokenIds.includes(token.id);

            const seat = SEAT_COLORS[token.color];
            const leftPct = ((coord.col + 0.5) / 5) * 100 + (isAnimatingThis ? 0 : offsetX);
            const topPct = ((coord.row + 0.5) / 5) * 100 + (isAnimatingThis ? 0 : offsetY);
            const sizeScale = isAnimatingThis ? 1 : count > 3 ? 0.7 : count > 1 ? 0.8 : 1;

            return (
              <button
                key={`${token.color}-${token.id}`}
                type="button"
                disabled={!isMovable}
                onClick={() => isMovable && onMoveToken(token.id)}
                aria-label={`${token.color} token ${token.id + 1}`}
                style={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                  transform: `translate(-50%, -50%) scale(${sizeScale})`,
                  zIndex: isAnimatingThis ? 40 : isMovable ? 30 : 10 + indexInGroup,
                }}
                className={`absolute flex h-[11.2%] w-[11.2%] items-center justify-center transition-[left,top] duration-[145ms] ease-out ${
                  isMovable ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
                }`}
              >
                {isMovable && (
                  <span className="absolute -inset-1 animate-ping rounded-full bg-[#f3d078]/80" />
                )}

                <span
                  key={hopKey > 0 ? `hop-${hopKey}` : 'idle'}
                  style={{
                    background: `radial-gradient(circle at 30% 28%, #ffffffb8 0%, ${seat.main} 36%, ${seat.rim} 100%)`,
                    borderColor: isMovable ? '#fef08a' : '#ffffffd9',
                  }}
                  className={`relative flex h-[84%] w-[84%] items-center justify-center rounded-full border-2 shadow-[0_3px_7px_rgba(0,0,0,0.52),inset_0_-2px_3px_rgba(0,0,0,0.28)] ${
                    hopKey > 0 ? 'animate-token-hop' : ''
                  } ${isMovable ? 'scale-115 ring-2 ring-[#f3d078]' : ''}`}
                >
                  <span className="flex h-[66%] w-[66%] items-center justify-center rounded-full border border-dashed border-white/65 text-[10px] font-extrabold text-white/95 drop-shadow sm:text-xs">
                    {token.id + 1}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
