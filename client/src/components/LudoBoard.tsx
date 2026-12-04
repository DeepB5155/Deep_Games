import {
  ALL_COLORS,
  COLOR_PALETTE,
  HOME_COLUMNS,
  OUTER_TRACK,
  STAR_TRACK_INDICES,
  YARD_SPOTS,
  getTokenCoord,
  type GameState,
  type PlayerColor,
  type TokenState,
} from '@ludo/shared';
import {
  getLudoRotationSteps,
  rotateCoord,
  rotateSvgBox,
  rotateSvgPoint,
} from '../lib/perspective';

interface LudoBoardProps {
  gameState: GameState;
  myColor: PlayerColor | null;
  perspectiveColor?: PlayerColor | null;
  animatingToken: { color: PlayerColor; tokenId: number; progress: number; hopKey: number } | null;
  captureEffect: { row: number; col: number; color: PlayerColor; key: number } | null;
  homeEffect: { color: PlayerColor; key: number } | null;
  onMoveToken: (tokenId: number) => void;
}

const YARD_BOXES: { color: PlayerColor; x: number; y: number }[] = [
  { color: 'red', x: 0, y: 0 },
  { color: 'green', x: 9, y: 0 },
  { color: 'yellow', x: 9, y: 9 },
  { color: 'blue', x: 0, y: 9 },
];

const START_CELLS: { color: PlayerColor; row: number; col: number }[] = [
  { color: 'red', row: 6, col: 1 },
  { color: 'green', row: 1, col: 8 },
  { color: 'yellow', row: 8, col: 13 },
  { color: 'blue', row: 13, col: 6 },
];

const HOME_ENTRY_CHEVRONS: { color: PlayerColor; row: number; col: number; symbol: string }[] = [
  { color: 'red', row: 7, col: 0, symbol: '»' },
  { color: 'green', row: 0, col: 7, symbol: '»' },
  { color: 'yellow', row: 7, col: 14, symbol: '«' },
  { color: 'blue', row: 14, col: 7, symbol: '«' },
];

const LUXURY_SEAT_COLORS: Record<PlayerColor, { main: string; rim: string; soft: string }> = {
  red: { main: '#df4a4f', rim: '#a82c31', soft: '#f9d7d8' },
  green: { main: '#30a46c', rim: '#1d754a', soft: '#d3f2e2' },
  yellow: { main: '#e3a52d', rim: '#a57111', soft: '#faeccb' },
  blue: { main: '#3c77e6', rim: '#2350ab', soft: '#d9e7fc' },
};

const BASE_CHEVRON_ANGLE: Record<PlayerColor, number> = {
  red: 0,
  green: 90,
  yellow: 180,
  blue: 270,
};

const CENTER_TRIANGLES: { color: PlayerColor; pts: [number, number][] }[] = [
  { color: 'red', pts: [[6, 6], [7.5, 7.5], [6, 9]] },
  { color: 'green', pts: [[6, 6], [9, 6], [7.5, 7.5]] },
  { color: 'yellow', pts: [[9, 6], [9, 9], [7.5, 7.5]] },
  { color: 'blue', pts: [[6, 9], [9, 9], [7.5, 7.5]] },
];

export function LudoBoard({
  gameState,
  myColor,
  perspectiveColor,
  animatingToken,
  captureEffect,
  homeEffect,
  onMoveToken,
}: LudoBoardProps) {
  const rotSteps = getLudoRotationSteps(perspectiveColor ?? myColor ?? 'red');
  const toView = (coord: { row: number; col: number }) => rotateCoord(coord, 15, rotSteps);

  const isMyTurn =
    gameState.phase === 'playing' &&
    myColor !== null &&
    gameState.currentTurnColor === myColor &&
    gameState.hasRolled;

  // Flatten tokens & apply step-by-step animation override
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
    const coord = getTokenCoord(item.token.color, item.token.id, item.effectiveProgress);
    const key = `${coord.row.toFixed(2)},${coord.col.toFixed(2)}`;
    const group = coordGroups.get(key) ?? [];
    group.push(item);
    coordGroups.set(key, group);
  }

  const cellBg = '#141a2b';
  const cellStroke = '#26314d';
  const yardInnerBg = '#101524';
  const starGold = '#d6a438';

  const rotatedCapture = captureEffect ? toView(captureEffect) : null;

  return (
    <div
      key={captureEffect ? `shake-${captureEffect.key}` : 'board-steady'}
      className={`relative aspect-square w-full max-w-[540px] select-none rounded-2xl border-2 border-[#e3b34a]/55 bg-[#1a1d17] p-[7px] shadow-[0_24px_50px_rgba(0,0,0,0.6)] ${
        captureEffect ? 'animate-board-shake' : ''
      }`}
    >
      {/* 4 Metallic Gold Corner Pin Dots (PlayLudoLive signature frame detail) */}
      <span className="pointer-events-none absolute left-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#f3d078] shadow" />
      <span className="pointer-events-none absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#f3d078] shadow" />
      <span className="pointer-events-none absolute bottom-1.5 left-1.5 h-1.5 w-1.5 rounded-full bg-[#f3d078] shadow" />
      <span className="pointer-events-none absolute bottom-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#f3d078] shadow" />

      <div className="relative h-full w-full overflow-hidden rounded-xl border border-[#e3b34a]/45">
        <svg viewBox="0 0 15 15" className="block h-full w-full">
          <rect x="0" y="0" width="15" height="15" fill={cellBg} />

          {/* Outer Track Cells */}
          {OUTER_TRACK.map((cell, idx) => {
            const viewCell = toView(cell);
            const isStar = STAR_TRACK_INDICES.has(idx);
            const startMatch = START_CELLS.find(
              (s) => s.row === cell.row && s.col === cell.col
            );
            const chevron = HOME_ENTRY_CHEVRONS.find(
              (h) => h.row === cell.row && h.col === cell.col
            );
            const fill = startMatch ? LUXURY_SEAT_COLORS[startMatch.color].main : cellBg;
            const chevronAngle = chevron
              ? (BASE_CHEVRON_ANGLE[chevron.color] + rotSteps * 90) % 360
              : 0;

            return (
              <g key={idx}>
                <rect
                  x={viewCell.col}
                  y={viewCell.row}
                  width="1"
                  height="1"
                  fill={fill}
                  stroke={cellStroke}
                  strokeWidth="0.04"
                />
                {startMatch && (
                  <text
                    x={viewCell.col + 0.5}
                    y={viewCell.row + 0.7}
                    textAnchor="middle"
                    fontSize="0.6"
                    fill="#ffffff"
                  >
                    ★
                  </text>
                )}
                {isStar && !startMatch && (
                  <text
                    x={viewCell.col + 0.5}
                    y={viewCell.row + 0.7}
                    textAnchor="middle"
                    fontSize="0.6"
                    fill={starGold}
                  >
                    ★
                  </text>
                )}
                {chevron && (
                  <text
                    x={viewCell.col + 0.5}
                    y={viewCell.row + 0.67}
                    textAnchor="middle"
                    fontSize="0.52"
                    fontWeight="700"
                    fill={LUXURY_SEAT_COLORS[chevron.color].main}
                    transform={
                      chevronAngle !== 0
                        ? `rotate(${chevronAngle}, ${viewCell.col + 0.5}, ${viewCell.row + 0.5})`
                        : undefined
                    }
                  >
                    »
                  </text>
                )}
              </g>
            );
          })}

          {/* Colored 5-Cell Home Columns */}
          {ALL_COLORS.map((color) =>
            HOME_COLUMNS[color].slice(0, 5).map((cell, idx) => {
              const viewCell = toView(cell);
              return (
                <rect
                  key={`${color}-home-${idx}`}
                  x={viewCell.col}
                  y={viewCell.row}
                  width="1"
                  height="1"
                  fill={LUXURY_SEAT_COLORS[color].main}
                  fillOpacity={0.78}
                  stroke={cellStroke}
                  strokeWidth="0.04"
                />
              );
            })
          )}

          {/* 4 Luxury Yards with Ivory Inner Cards, Subtle Curves & Recessed Sockets */}
          {YARD_BOXES.map(({ color, x: origX, y: origY }) => {
            const { x, y } = rotateSvgBox(origX, origY, 6, 6, 15, rotSteps);
            const seatPalette = LUXURY_SEAT_COLORS[color];
            const isActiveSeat = gameState.players.some((p) => p.color === color);
            const isTurnCorner =
              gameState.phase === 'playing' && gameState.currentTurnColor === color;

            return (
              <g key={color} opacity={isActiveSeat ? 1 : 0.4}>
                <rect
                  x={x}
                  y={y}
                  width="6"
                  height="6"
                  fill={seatPalette.main}
                  fillOpacity={0.8}
                  stroke={isTurnCorner ? '#f3d078' : '#1a1d17'}
                  strokeWidth={isTurnCorner ? '0.14' : '0.06'}
                />
                <rect
                  x={x + 0.85}
                  y={y + 0.85}
                  width="4.3"
                  height="4.3"
                  rx="0.52"
                  fill={yardInnerBg}
                  stroke={seatPalette.rim}
                  strokeOpacity="0.28"
                  strokeWidth="0.06"
                />
                {/* Subtle S-curve filigree lines inside yard */}
                <path
                  d={`M ${x + 0.95} ${y + 3} Q ${x + 3} ${y + 2.35}, ${x + 5.05} ${y + 3}`}
                  fill="none"
                  stroke="#ffffff14"
                  strokeWidth="0.04"
                />
                <path
                  d={`M ${x + 3} ${y + 0.95} Q ${x + 3.65} ${y + 3}, ${x + 3} ${y + 5.05}`}
                  fill="none"
                  stroke="#ffffff14"
                  strokeWidth="0.04"
                />

                {YARD_SPOTS[color].map((spot, i) => {
                  const viewSpot = toView(spot);
                  return (
                    <g key={i}>
                      <circle
                        cx={viewSpot.col + 0.5}
                        cy={viewSpot.row + 0.5}
                        r="0.55"
                        fill="#1d263b"
                        stroke={seatPalette.main}
                        strokeOpacity="0.45"
                        strokeWidth="0.07"
                      />
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Center 3x3 Home Triangles + Circular Gold Star Medallion */}
          <g stroke="#1a1d17" strokeWidth="0.05">
            {CENTER_TRIANGLES.map(({ color, pts }) => {
              const pointsAttr = pts
                .map(([px, py]) => {
                  const rp = rotateSvgPoint(px, py, 15, rotSteps);
                  return `${rp.x},${rp.y}`;
                })
                .join(' ');
              return (
                <polygon
                  key={color}
                  points={pointsAttr}
                  fill={LUXURY_SEAT_COLORS[color].main}
                />
              );
            })}
          </g>
          <circle
            cx="7.5"
            cy="7.5"
            r="0.54"
            fill={homeEffect ? '#fef08a' : '#f7f3e8'}
            stroke="#e3b34a"
            strokeWidth="0.08"
          />
          <circle
            cx="7.5"
            cy="7.5"
            r="0.39"
            fill="#e3b34a"
          />
          <text
            x="7.5"
            y="7.67"
            textAnchor="middle"
            fontSize="0.46"
            fill="#ffffff"
          >
            ★
          </text>
        </svg>

        {/* Capture Burst Effect */}
        {rotatedCapture && captureEffect && (
          <span
            key={captureEffect.key}
            style={{
              left: `${((rotatedCapture.col + 0.5) / 15) * 100}%`,
              top: `${((rotatedCapture.row + 0.5) / 15) * 100}%`,
              borderColor: COLOR_PALETTE[captureEffect.color].hex,
            }}
            className="animate-capture-ring pointer-events-none absolute z-35 h-8 w-8 rounded-full border-4 bg-[#f3d078]/35"
          />
        )}

        {/* Glossy 3D Orb Pawn Layer */}
        <div className="pointer-events-none absolute inset-0">
          {allTokens.map(({ token, effectiveProgress, hopKey }) => {
            const rawCoord = getTokenCoord(token.color, token.id, effectiveProgress);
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
              const angle = (indexInGroup / count) * Math.PI * 2;
              const spread = count === 2 ? 1.15 : 1.4;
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

            const seat = LUXURY_SEAT_COLORS[token.color];
            const leftPct = ((coord.col + 0.5) / 15) * 100 + (isAnimatingThis ? 0 : offsetX);
            const topPct = ((coord.row + 0.5) / 15) * 100 + (isAnimatingThis ? 0 : offsetY);
            const sizeScale = isAnimatingThis ? 1 : count > 1 ? 0.78 : 1;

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
                className={`absolute flex h-[7.6%] w-[7.6%] items-center justify-center transition-[left,top] duration-[145ms] ease-out ${
                  isMovable ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
                }`}
              >
                {isMovable && (
                  <span className="absolute -inset-1 animate-ping rounded-full bg-[#f3d078]/80" />
                )}

                {/* Glossy 3D Gem Orb */}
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
                  {/* Dotted concentric inner orb ring */}
                  <span className="flex h-[66%] w-[66%] items-center justify-center rounded-full border border-dashed border-white/65 text-[9px] font-extrabold text-white/95 drop-shadow sm:text-[10px]">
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
