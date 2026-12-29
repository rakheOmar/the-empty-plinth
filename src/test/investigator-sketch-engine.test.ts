import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { caseFile, openBloodWasm } from '@/lib/blood-engine';
import { ALL_SLOT_IDS } from '@/lib/constants';
import type { BoardPlacements, EngineInterviewContext, EngineState, Report } from '@/types/game';

type SketchState = EngineState & { investigator_sketch?: BoardPlacements; code?: string };
const empty = Object.fromEntries(ALL_SLOT_IDS.map(slot => [slot,'unknown'])) as BoardPlacements;
const first: BoardPlacements = { ...empty, '1844-arthur': 'desk', '1844-operator': 'inactive' };
const second: BoardPlacements = { ...empty, '1844-arthur': 'alley', '1844-operator': 'another person' };
const challenge = { op: 'context', id: 'arthur', mode: 'confront', slot: '1844-operator', cards: ['panel','alley'], stance: 'press' };

async function fixture() {
  const buf = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
  const run = await openBloodWasm(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const send = <T>(state: SketchState | undefined, command: Record<string, unknown>) =>
    run<T>({ case_file: caseFile, state, command }, 'investigation\n');
  const start = send<SketchState>(undefined, { op: 'start' });
  const search = (state: SketchState, id: string) => send<SketchState>(state, { op: 'search', id });
  const save = (state: SketchState, placements: BoardPlacements, cards: string[] = []) => send<SketchState>(state, { op: 'sketch', cards, placements });
  return { send, start, search, save };
}

describe('investigator sketch is independent from witness testimony', () => {
  it('saves and revises a nine-slot case-global sketch, but never creates a witness record, pass or lead', async () => {
    const { send, start, search, save } = await fixture();
    const collected = ['security','panel','alley'].reduce(search,start);
    const saved = save(collected, first);
    expect(saved.error).toBeUndefined();
    expect(saved.investigator_sketch).toEqual(first);
    const { investigator_sketch: _sketch, ...other } = saved;
    const { investigator_sketch: _previousSketch, ...previous } = collected;
    expect(other).toEqual(previous);
    expect(send<SketchState>(saved, challenge).error).toMatch(/doesn't contradict a recorded placement/);
    expect(send<SketchState>(saved, { op: 'rewind', id: 'arthur' }).error).toMatch(/second pass/);
    const modelContext = send<EngineInterviewContext>(saved, { op: 'context', mode: 'reconstruct', id: 'arthur', cards: [], stance: 'press' });
    expect(modelContext.board).toEqual({});
    expect(modelContext.existing).toEqual([]);
    expect(modelContext.recent_turns).toEqual([]);
    expect(modelContext.options.map(option=>option.id)).toEqual(['statement']);
    const updated = save(saved, second, ['panel','alley']);
    expect(updated.error).toBeUndefined();
    expect(updated.investigator_sketch).toEqual(second);
    expect(updated.statements ?? {}).toEqual({});
    expect(updated.tips ?? []).toEqual([]);
    expect(updated.second ?? []).toEqual([]);
    expect(updated.signed ?? []).toEqual([]);
    expect(send<Report>(updated, { op: 'preview' })).toEqual(send<Report>(collected, { op: 'preview' }));
  });

  it('checks actual attachments, exact slot set, observed facts, nonempty theory and physical consistency', async () => {
    const { send, start, search, save } = await fixture();
    expect(save(start,first,['alley']).error).toMatch(/Collect each exhibit/);
    const collected = ['security','panel','alley'].reduce(search,start);
    const good = save(collected,first);
    expect(good.error).toBeUndefined();
    for (const placements of [{...first,'1844-arthur':'invalid'}, {'1844-arthur':'desk'}, {...first,'invented-slot':'unknown'}]) {
      expect(send<SketchState>(good, { op:'sketch', cards:[], placements }).code).toBe('invalid-placement');
    }
    expect(save(good,empty).code).toBe('invalid-sketch');
    expect(save(good,first,['alley']).code).toBe('invalid-placement');
    expect(save(good,{...first,'1844-operator':'Arthur'}).code).toBe('panel-conflict');
    expect(send<SketchState>(good,{op:'sketch',id:'arthur',mode:'reconstruct',choice:'statement',cards:[],placements:first}).code).toBe('invalid-sketch');
    expect(good.investigator_sketch).toEqual(first);
    expect(good.statements ?? {}).toEqual({});
    expect(save(good,second,['alley','panel']).error).toBeUndefined();
  });

  it('real witness commit and confrontation remain separate; rewind keeps saved sketch', async () => {
    const { send, start, search, save } = await fixture();
    const collected = ['security','panel','alley'].reduce(search,start);
    const saved = save(collected, second, ['panel','alley']);
    const witness = send<SketchState>(saved, { op:'commit', mode:'reconstruct', id:'arthur', choice:'statement', cards:[], placements:first });
    expect(witness.error).toBeUndefined();
    expect(witness.statements?.arthur?.at(-1)?.board).toEqual(first);
    expect(witness.investigator_sketch).toEqual(second);
    const ctx = send<EngineInterviewContext>(witness,challenge);
    expect(ctx.challenge).toMatch(/another person/);
    const revised = send<SketchState>(witness,{...challenge,op:'commit',choice:'ask-apprentice',placements:{'1844-operator':'another person','1844-arthur':'alley'}});
    expect(revised.error).toBeUndefined();
    expect(revised.tips).toContain('ask-june');
    expect(revised.investigator_sketch).toEqual(second);
    expect(revised.statements?.arthur?.at(-1)?.board?.['1844-operator']).toBe('another person');
    const rewound=send<SketchState>(revised,{op:'rewind',id:'arthur'});
    expect(rewound.error).toBeUndefined();
    expect(rewound.investigator_sketch).toEqual(second);
    expect(send<EngineInterviewContext>(rewound, { op:'context',mode:'reconstruct',id:'arthur',cards:[],stance:'press' }).board).toEqual({});
    expect(send<SketchState>(rewound,challenge).error).toMatch(/doesn't contradict a recorded placement/);
    expect(save(rewound,first).investigator_sketch).toEqual(first);
  });

  it('closed case cannot save sketches; new start has no sketch or witness history', async () => {
    const { send, start, search, save } = await fixture();
    const s=save(['maintenance','annex','crate-11'].reduce(search,start),first);
    const report=send<Report & {state_delta:{filed:true}}>(s,{op:'file',findings:['recovery']});
    expect(report.state_delta.filed).toBe(true);
    const closed={...s,...report.state_delta};
    expect(save(closed,second).code).toBe('case-closed');
    expect(closed.investigator_sketch).toEqual(first);
    const fresh=send<SketchState>(closed,{op:'start'});
    expect(fresh.investigator_sketch ?? {}).toEqual({});
    expect(fresh.statements ?? {}).toEqual({});
    expect(fresh.filed).not.toBe(true);
  });
});
