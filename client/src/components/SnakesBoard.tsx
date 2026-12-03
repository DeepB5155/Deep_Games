import {
  COLOR_PALETTE,
  SNAKES_LADDERS,
  SNAKES_LADDER_MAP,
  SNAKES_SERPENTS,
  SNAKES_SERPENT_MAP,
  getSnakesCoord,
  type GameState,
  type PlayerColor,
  type TokenState,
} from '@ludo/shared';

interface SnakesBoardProps {
  gameState: GameState;
  myColor: PlayerColor | null;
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

const SNAKE_PALETTES = [
  { body: '#e5484d', stripe: '#ffb4a2' },
  { body: '#a855f7', stripe: '#e9d5ff' },
  { body: '#ec4899', stripe: '#fbcfe8' },
  { body: '#f97316', stripe: '#fed7aa' },
  { body: '#10b981', stripe: '#a7f3d0' },
];

export function SnakesBoard({
  gameState,
  myColor,
  animatingToken,
  captureEffect,
  homeEffect,
  onMoveToken,
}: SnakesBoardProps) {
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
    const coord = getSnakesCoord(item.effectiveProgress);
    const key = `${coord.row},${coord.col}`;
    const group = coordGroups.get(key) ?? [];
    group.push(item);
    coordGroups.set(key, group);
  }

  const squares = Array.from({ length: 100 }, (_, i) => i + 1);

  return (
    <div
      key={captureEffect ? `shake-${captureEffect.key}` : 'snakes-board-steady'}
      className={`relative aspect-square w-full max-w-[540px] select-none rounded-2xl border-2 border-[#e3b34a]/55 bg-[#1a1d17] p-[7px] shadow-[0_24px_50px_rgba(0,0,0,0.6)] ${
        captureEffect ? 'animate-board-shake' : ''
      }`}
    >
      {/* 4 Metallic Gold Corner Pin Dots */}
      <span className="pointer-events-none absolute left-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#f3d078] shadow" />
      <span className="pointer-events-none absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#f3d078] shadow" />
      <span className="pointer-events-none absolute bottom-1.5 left-1.5 h-1.5 w-1.5 rounded-full bg-[#f3d078] shadow" />
      <span className="pointer-events-none absolute bottom-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#e3b34a] shadow" />

      <div className="relative h-full w-full overflow-hidden rounded-xl border border-[#e3b34a]/45">
        <svg viewBox="0 0 10 10" className="block h-full w-full">
          {/* 10x10 Checkered Boustrophedon Cells */}
          {squares.map((sq) => {
            const { row, col } = getSnakesCoord(sq);
            const isAlt = (row + col) % 2 === 1;
            const isStart = sq === 1;
            const isFinish = sq === 100;
            const isLadderHead = SNAKES_LADDER_MAP.has(sq);
            const isSnakeHead = SNAKES_SERPENT_MAP.has(sq);

            let fill = isAlt ? '#192136' : '#141a2b';
            if (isStart) fill = '#1e352f';
            if (isFinish) fill = homeEffect ? '#856414' : '#4a3810';

            return (
              <g key={sq}>
                <rect
                  x={col}
                  y={row}
                  width="1"
                  height="1"
                  fill={fill}
                  stroke="#283454"
                  strokeWidth="0.028"
                />
                <text
                  x={col + 0.1}
                  y={row + 0.32}
                  fontSize={isFinish ? '0.25' : '0.26'}
                  fontWeight={isStart || isFinish ? '800' : '700'}
                  fill={
                    isFinish
                      ? '#fef08a'
                      : isStart
                        ? '#4cc38a'
                        : isLadderHead
                          ? '#86efac'
                          : isSnakeHead
                            ? '#fca5a5'
                            : '#8791b0'
                  }
                >
                  {sq}
                </text>
                {isFinish && (
                  <text
                    x={col + 0.56}
                    y={row + 0.78}
                    textAnchor="middle"
                    fontSize="0.48"
                    fill="#f3d078"
                  >
                    ★
                  </text>
                )}
              </g>
            );
          })}

          {/* Ladders */}
          {SNAKES_LADDERS.map(({ from, to }) => {
            const start = getSnakesCoord(from);
            const end = getSnakesCoord(to);
            const x1 = start.col + 0.5;
            const y1 = start.row + 0.5;
            const x2 = end.col + 0.5;
            const y2 = end.row + 0.5;
            const dx = x2 - x1;
            const dy = y2 - y1;
            const len = Math.hypot(dx, dy) || 1;
            const nx = (-dy / len) * 0.14;
            const ny = (dx / len) * 0.14;

            const rungCount = Math.max(3, Math.floor(len * 2.2));
            const rungs = Array.from({ length: rungCount }, (_, idx) => {
              const t = (idx + 1) / (rungCount + 1);
              const cx = x1 + dx * t;
              const cy = y1 + dy * t;
              return { xA: cx - nx, yA: cy - ny, xB: cx + nx, yB: cy + ny };
            });

            return (
              <g key={`ladder-${from}-${to}`} opacity="0.86">
                {rungs.map((r, idx) => (
                  <line
                    key={idx}
                    x1={r.xA}
                    y1={r.yA}
                    x2={r.xB}
                    y2={r.yB}
                    stroke="#eab308"
                    strokeWidth="0.055"
                    strokeLinecap="round"
                  />
                ))}
                <line
                  x1={x1 - nx}
                  y1={y1 - ny}
                  x2={x2 - nx}
                  y2={y2 - ny}
                  stroke="#f3d078"
                  strokeWidth="0.068"
                  strokeLinecap="round"
                />
                <line
                  x1={x1 + nx}
                  y1={y1 + ny}
                  x2={x2 + nx}
                  y2={y2 + ny}
                  stroke="#f3d078"
                  strokeWidth="0.068"
                  strokeLinecap="round"
                />
              </g>
            );
          })}

          {/* Stylized Winding Snakes */}
          {SNAKES_SERPENTS.map(({ from, to }, idx) => {
            const head = getSnakesCoord(from);
            const tail = getSnakesCoord(to);
            const hx = head.col + 0.5;
            const hy = head.row + 0.5;
            const tx = tail.col + 0.5;
            const ty = tail.row + 0.5;

            const dx = tx - hx;
            const dy = ty - hy;
            const len = Math.hypot(dx, dy) || 1;
            const perpX = -dy / len;
            const perpY = dx / len;
            const wave = Math.min(0.62, Math.max(0.32, len * 0.18));
            const sign = idx % 2 === 0 ? 1 : -1;

            const c1x = hx + dx * 0.32 + perpX * wave * sign;
            const c1y = hy + dy * 0.32 + perpY * wave * sign;
            const c2x = hx + dx * 0.68 - perpX * wave * sign;
            const c2y = hy + dy * 0.68 - perpY * wave * sign;
            const pathD = `M ${hx} ${hy} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tx} ${ty}`;
            const style = SNAKE_PALETTES[idx % SNAKE_PALETTES.length];

            return (
              <g key={`snake-${from}-${to}`} opacity="0.9">
                <path
                  d={pathD}
                  fill="none"
                  stroke="#0b0d16"
                  strokeWidth="0.22"
                  strokeLinecap="round"
                  opacity="0.45"
                />
                <path
                  d={pathD}
                  fill="none"
                  stroke={style.body}
                  strokeWidth="0.15"
                  strokeLinecap="round"
                />
                <path
                  d={pathD}
                  fill="none"
                  stroke={style.stripe}
                  strokeWidth="0.06"
                  strokeDasharray="0.16 0.2"
                  strokeLinecap="round"
                  opacity="0.8"
                />
                {/* Snake Head */}
                <circle
                  cx={hx}
                  cy={hy}
                  r="0.17"
                  fill={style.body}
                  stroke="#0b0d16"
                  strokeWidth="0.03"
                />
                <circle cx={hx - 0.05} cy={hy - 0.04} r="0.035" fill="#ffffff" />
                <circle cx={hx + 0.05} cy={hy - 0.04} r="0.035" fill="#ffffff" />
                <circle cx={hx - 0.05} cy={hy - 0.04} r="0.017" fill="#0b0d16" />
                <circle cx={hx + 0.05} cy={hy - 0.04} r="0.017" fill="#0b0d16" />
              </g>
            );
          })}
        </svg>

        {/* Snake Bite Burst Effect */}
        {captureEffect && (
          <span
            key={captureEffect.key}
            style={{
              left: `${((captureEffect.col + 0.5) / 10) * 100}%`,
              top: `${((captureEffect.row + 0.5) / 10) * 100}%`,
              borderColor: COLOR_PALETTE[captureEffect.color].hex,
            }}
            className="animate-capture-ring pointer-events-none absolute z-35 h-10 w-10 rounded-full border-4 bg-[#e5484d]/35"
          />
        )}

        {/* Glossy 3D Orb Pawns */}
        <div className="pointer-events-none absolute inset-0">
          {allTokens.map(({ token, effectiveProgress, hopKey }) => {
            const coord = getSnakesCoord(effectiveProgress);
            const key = `${coord.row},${coord.col}`;
            const group = coordGroups.get(key) ?? [];
            const indexInGroup = group.findIndex(
              (g) => g.token.color === token.color && g.token.id === token.id
            );
            const count = group.length;

            let offsetX = 0;
            let offsetY = 0;
            if (count > 1) {
              const angle = (indexInGroup / count) * Math.PI * 2 - Math.PI / 4;
              const spread = count === 2 ? 1.8 : 2.1;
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
            const leftPct = ((coord.col + 0.5) / 10) * 100 + (isAnimatingThis ? 0 : offsetX);
            const topPct = ((coord.row + 0.5) / 10) * 100 + (isAnimatingThis ? 0 : offsetY);
            const sizeScale = isAnimatingThis ? 1 : count > 1 ? 0.8 : 1;

            return (
              <button
                key={`${token.color}-${token.id}`}
                type="button"
                disabled={!isMovable}
                onClick={() => isMovable && onMoveToken(token.id)}
                aria-label={`${token.color} token`}
                style={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                  transform: `translate(-50%, -50%) scale(${sizeScale})`,
                  zIndex: isAnimatingThis ? 40 : isMovable ? 30 : 10 + indexInGroup,
                }}
                className={`absolute flex h-[7.2%] w-[7.2%] items-center justify-center transition-[left,top] duration-[150ms] ease-out ${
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
                  className={`relative flex h-[86%] w-[86%] items-center justify-center rounded-full border-2 shadow-[0_3px_7px_rgba(0,0,0,0.52),inset_0_-2px_3px_rgba(0,0,0,0.28)] ${
                    hopKey > 0 ? 'animate-token-hop' : ''
                  } ${isMovable ? 'scale-115 ring-2 ring-[#f3d078]' : ''}`}
                >
                  <span className="h-[40%] w-[40%] rounded-full bg-white/80 shadow" />
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
