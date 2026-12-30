import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DitherAvatar } from '@/components/DitherAvatar';
import type { CastId } from '@/types/game';

const palettes: Record<CastId, string[]> = {
  arthur: ['#7b5e3b', '#b98f56', '#e5cfa4'], june: ['#48665a', '#7aa18f', '#d2e2d7'],
  sato: ['#5a5368', '#8d829f', '#d9d3e2'], mara: ['#333332', '#6a6966', '#d8d7d2'],
  tom: ['#8a553d', '#c58262', '#ecd0be'], clerk: ['#4e5d6c', '#8295a8', '#d3dce4'],
  reporter: ['#7c5c63', '#b38b93', '#e6d5d8'], edna: ['#7a6838', '#bfa663', '#eae0be'],
  daria: ['#4a6148', '#7e9b7a', '#d4e0d2'], runner: ['#5e5a55', '#968f86', '#dcd8d3'],
};
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
function originalGrid(id: CastId) {
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const shift = ((h >>> 0) % 100 % 5) * 0.08 - 0.16;
  const [c0, c1, c2] = palettes[id];
  return Array.from({ length: 64 }, (_, index) => {
    const x = index % 8, y = Math.floor(index / 8);
    const t = ((x * 0.65 + (7 - y) * 0.35) / 7 + shift) * 2;
    const b = BAYER[y % 4][x % 4] / 16;
    return t >= 1 ? t - 1 > b ? c2 : c1 : t > b ? c1 : c0;
  });
}
function pathGrid(markup: string) {
  const cells: string[] = Array(64).fill('');
  const paths = [...markup.matchAll(/<path fill="([^"]+)" d="([^"]+)"/g)];
  expect(paths.length).toBeGreaterThan(0);
  expect(paths.length).toBeLessThanOrEqual(3);
  for (const [, fill, d] of paths) {
    for (const [, x0, y, x1, y1, closing] of d.matchAll(/M(\d+) (\d+)H(\d+)V(\d+)H(\d+)Z/g)) {
      expect(Number(y1)).toBe(Number(y) + 1);
      expect(closing).toBe(x0);
      for (let x = Number(x0); x < Number(x1); x++) {
        const index = Number(y) * 8 + x;
        expect(cells[index]).toBe('');
        cells[index] = fill;
      }
    }
  }
  return cells;
}
describe('compact deterministic avatar geometry', () => {
  it('covers every visible grid cell with exactly the old color across all ten cast IDs and scales', () => {
    for (const id of Object.keys(palettes) as CastId[]) {
      for (const size of [18, 24, 28, 40]) {
        const markup = renderToStaticMarkup(createElement(DitherAvatar, { id, size, className: 'custom' }));
        expect(markup).toContain('class="dither-avatar custom"');
        expect(markup).toContain(`width="${size}" height="${size}"`);
        expect(markup).toContain('viewBox="0 0 8 8"');
        expect(markup).toContain('shape-rendering="crispEdges"');
        expect(markup).toContain('aria-hidden="true"');
        expect(markup).not.toContain('<rect');
        expect(pathGrid(markup)).toEqual(originalGrid(id));
      }
    }
  });
});
