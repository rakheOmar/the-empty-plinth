import type { CastId } from '@/types/game';

const PALETTES: Record<CastId, [string, string, string]> = {
  arthur: ['#7b5e3b', '#b98f56', '#e5cfa4'],
  june: ['#48665a', '#7aa18f', '#d2e2d7'],
  sato: ['#5a5368', '#8d829f', '#d9d3e2'],
  mara: ['#333332', '#6a6966', '#d8d7d2'],
  tom: ['#8a553d', '#c58262', '#ecd0be'],
  clerk: ['#4e5d6c', '#8295a8', '#d3dce4'],
  reporter: ['#7c5c63', '#b38b93', '#e6d5d8'],
  edna: ['#7a6838', '#bfa663', '#eae0be'],
  daria: ['#4a6148', '#7e9b7a', '#d4e0d2'],
  runner: ['#5e5a55', '#968f86', '#dcd8d3'],
};

const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  }
  return (h >>> 0) % 100;
}

export interface DitherAvatarProps {
  id: CastId;
  size?: number;
  className?: string;
}

const GRID = 8;
const cachedPaths = new Map<CastId, readonly { fill: string; d: string }[]>();

function pathsFor(id: CastId) {
  const cached = cachedPaths.get(id);
  if (cached) return cached;
  const [c0, c1, c2] = PALETTES[id] ?? PALETTES.mara;
  const shift = (hashSeed(id) % 5) * 0.08 - 0.16;
  const paths = new Map<string, string>();
  for (let y = 0; y < GRID; y++) {
    function fillAt(x: number) {
      const grad = (x * 0.65 + (GRID - 1 - y) * 0.35) / (GRID - 1) + shift;
      const b = BAYER[y % 4][x % 4] / 16;
      const t = grad * 2;
      return t >= 1 ? t - 1 > b ? c2 : c1 : t > b ? c1 : c0;
    }
    for (let start = 0; start < GRID;) {
      const fill = fillAt(start);
      let end = start + 1;
      while (end < GRID && fillAt(end) === fill) end++;
      // Row-major opaque rectangles cover their predecessors' .04 overlap inside this viewBox.
      // The final visible regions are whole cells; retain crisp edges and combine same-color runs.
      paths.set(fill, (paths.get(fill) ?? '') + `M${start} ${y}H${end}V${y + 1}H${start}Z`);
      start = end;
    }
  }
  const result = [...paths].map(([fill, d]) => ({ fill, d }));
  cachedPaths.set(id, result);
  return result;
}

export function DitherAvatar({ id, size = 28, className }: DitherAvatarProps) {
  return (
    <svg
      className={className ? `dither-avatar ${className}` : 'dither-avatar'}
      width={size}
      height={size}
      style={{ width: size, height: size, flexShrink: 0 }}
      viewBox={`0 0 ${GRID} ${GRID}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {pathsFor(id).map(({ fill, d }) => <path key={fill} fill={fill} d={d} />)}
    </svg>
  );
}
