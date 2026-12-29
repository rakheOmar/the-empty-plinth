import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { caseFile, openBloodWasm } from '@/lib/blood-engine';
import type { EngineInterviewContext, EngineState } from '@/types/game';

describe('narrow witness scope guards', () => {
  it('retires June runner directive only after the runner record was shown in the current pass', async () => {
    const buf = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
    const run = await openBloodWasm(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    const send = <T>(state: EngineState | undefined, command: Record<string, unknown>) =>
      run<T>({ case_file: caseFile, state, command }, 'investigation\n');
    let state = send<EngineState>(undefined, { op: 'start' });
    for (const lead of ['security', 'panel', 'alley', 'roster', 'runner']) {
      state = send<EngineState>(state, { op: 'search', id: lead });
      expect(state.error).toBeUndefined();
    }
    const opts = (prior: EngineState, cards: string[]) => send<EngineInterviewContext>(prior, {
      op: 'context', mode: 'question', id: 'june', cards, stance: 'press',
    }).options.map(option => option.id);
    expect(opts(state, ['apprentice-key'])).toContain('point-to-runner');
    expect(opts(state, ['panel', 'alley', 'runner'])).not.toContain('point-to-runner');
    expect(opts(state, ['panel', 'alley', 'runner'])).toContain('request-privacy');
    const blocked = send<EngineState>(state, {
      op: 'commit', mode: 'question', id: 'june', cards: ['panel', 'alley', 'runner'], choice: 'point-to-runner',
    });
    expect(blocked.error).toMatch(/unavailable/);

    const shown = send<EngineState>(state, {
      op: 'commit', mode: 'ask', id: 'june', cards: ['runner'], choice: 'statement',
      question: 'Do you recall the runner?', answer: 'I remember the delivery.',
    });
    expect(shown.error).toBeUndefined();
    expect(opts(shown, ['apprentice-key'])).not.toContain('point-to-runner');
    expect(opts(shown, ['panel', 'alley'])).toContain('request-privacy');
    const offered = send<EngineState>(shown, {
      op: 'commit', mode: 'question', id: 'june', cards: ['panel', 'alley'], choice: 'request-privacy',
    });
    expect(offered.offered).toBe(true);
    const rewound = send<EngineState>(shown, { op: 'rewind', id: 'june' });
    expect(rewound.error).toBeUndefined();
    expect(opts(rewound, ['apprentice-key'])).toContain('point-to-runner');
  });
});
