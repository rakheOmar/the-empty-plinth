import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { writeFileSync } from 'node:fs';
import { it, expect } from 'vitest';
import { DitherAvatar as Baseline } from '../../../transcript-stress-candidate/src/components/DitherAvatar';
import { DitherAvatar as Candidate } from '@/components/DitherAvatar';
import type { CastId } from '@/types/game';

it('exports the actual React SVG markup for pixel comparison', () => {
  const ids: CastId[] = ['arthur','june','sato','mara','tom','clerk','reporter','edna','daria','runner'];
  const variants=ids.flatMap(id=>[18,24,28,40].map(size=>({
    id,size,
    baseline:renderToStaticMarkup(createElement(Baseline,{id,size})),
    candidate:renderToStaticMarkup(createElement(Candidate,{id,size})),
  })));
  expect(variants).toHaveLength(40);
  writeFileSync(process.env.AVATAR_EXPORT!,JSON.stringify(variants,null,2));
});
