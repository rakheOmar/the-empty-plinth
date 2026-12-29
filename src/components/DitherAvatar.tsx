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

export function DitherAvatar({ id, size = 28, className }: DitherAvatarProps) {
  const [c0, c1, c2] = PALETTES[id] ?? PALETTES.mara;
  const shift = (hashSeed(id) % 5) * 0.08 - 0.16;
  const grid = 8;

  const cells: Array<{ key: string; x: number; y: number; fill: string }> = [];
  for (let y = 0; y < grid; y++) {
    for (let x = 0; x < grid; x++) {
      const grad = (x * 0.65 + (grid - 1 - y) * 0.35) / (grid - 1) + shift;
      const b = BAYER[y % 4][x % 4] / 16;
      const t = grad * 2;
      let fill = c0;
      if (t >= 1) fill = t - 1 > b ? c2 : c1;
      else fill = t > b ? c1 : c0;
      cells.push({ key: `${x}-${y}`, x, y, fill });
    }
  }

  return (
    <svg
      className={className ? `dither-avatar ${className}` : 'dither-avatar'}
      width={size}
      height={size}
      style={{ width: size, height: size, flexShrink: 0 }}
      viewBox={`0 0 ${grid} ${grid}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {cells.map((cell) => (
        <rect
          key={cell.key}
          x={cell.x}
          y={cell.y}
          width={1.04}
          height={1.04}
          fill={cell.fill}
        />
      ))}
    </svg>
  );
}
