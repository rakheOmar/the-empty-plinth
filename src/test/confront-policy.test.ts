import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBloodEngine, type BloodEngine } from '@/lib/blood-engine';
import { prepareTestimony, witnessCommit } from '@/lib/testimony-policy';
import type { BoardPlacements, InterviewCommand, SlotId } from '@/types/game';

const firstBoard: BoardPlacements = {
  '1842-arthur': 'alley', '1842-carton': 'van', '1842-operator': 'inactive',
  '1844-arthur': 'panel', '1844-carton': 'threshold', '1844-operator': 'Arthur',
  '1846-arthur': 'inside', '1846-carton': 'inside', '1846-operator': 'inactive',
};

async function setup(board: BoardPlacements) {
  const bytes = readFileSync(new URL('../../engine/build/engine.wasm', import.meta.url));
  vi.stubGlobal('fetch', async () => new Response(bytes));
  const engine = await createBloodEngine();
  for (const lead of ['security', 'panel', 'alley']) engine.search(lead);
  engine.commit({ op: 'commit', mode: 'reconstruct', choice: 'statement', id: 'arthur', placements: board, cards: [], stance: 'press' });
  return engine;
}

const command = (slot: SlotId, show: string[]): InterviewCommand => ({ mode:'confront', id:'arthur', stance:'press', slot, show, question:'' });
const context = (engine: BloodEngine, cmd: InterviewCommand) => engine.buildContext({
  mode:cmd.mode, id:cmd.id, cards:cmd.show, stance:cmd.stance, slot:cmd.slot, question:cmd.question,
});
type PlacementSchema = { properties: Record<string,{ enum: string[] }>; required: string[]; additionalProperties: false };
function placementSchema(request: ReturnType<typeof prepareTestimony>): PlacementSchema | { anyOf: PlacementSchema[] } {
  return (request.schema.properties as { placements: PlacementSchema | { anyOf: PlacementSchema[] } }).placements;
}
const result = (option: string, placements: BoardPlacements) => JSON.stringify({option, placements});

afterEach(() => vi.unstubAllGlobals());

describe('Minico confrontation projection and physical constraints with real Blood WASM', () => {
  it('offers only the challenged slot and exact currently shown collateral, never the unsupported 18:46 operator', async () => {
    const e = await setup({...firstBoard, '1844-arthur':'alley', '1844-operator':'inactive'});
    const cmd = command('1844-operator',['panel','alley']);
    const ctx = context(e, cmd);
    expect(ctx.slots).toEqual({'1844-operator':['another person','unknown'],'1844-carton':['tailgate']});
    const request = prepareTestimony(ctx);
    expect(request.prompt).toContain('Other changes must use listed evidence-supported values');
    const schema = placementSchema(request);
    if ('anyOf' in schema) throw Error('Unexpected branch without a physical coupling');
    expect(Object.keys(schema.properties).sort()).toEqual(['1844-carton','1844-operator']);
    expect(schema.required).toEqual(['1844-operator']);
    expect(schema.properties['1844-operator'].enum).toEqual(['another person','unknown']);
    expect(schema.properties['1844-carton'].enum).toEqual(['tailgate']);
    expect(schema.additionalProperties).toBe(false);
    const choose = 'ask-apprentice';
    expect(() => request.parse(result(choose, {'1844-operator':'another person','1846-operator':'Arthur'}))).toThrow(/invalid placement/);
    expect(() => request.parse(result(choose, {'1844-operator':'another person','1844-carton':'unknown'}))).toThrow(/invalid placement/);
    const before = e.getNotebook('arthur',null).board;
    const legal = request.parse(result(choose, {'1844-operator':'another person','1844-carton':'tailgate'}));
    e.commit(witnessCommit(cmd, ctx, legal));
    expect(e.getNotebook('arthur',null).board).toEqual({...before,'1844-operator':'another person','1844-carton':'tailgate'});
  });

  it('requires the linked withdrawal only when the actual challenged location conflicts with the original operator', async () => {
    const e = await setup(firstBoard);
    const cmd = command('1844-arthur',['alley']);
    const ctx = context(e,cmd);
    expect(ctx.slots['1844-arthur']).toEqual(['alley','unknown']);
    expect(ctx.slots['1844-operator']).toEqual(['unknown']);
    const request = prepareTestimony(ctx);
    const schema = placementSchema(request);
    if (!('anyOf' in schema)) throw Error('Expected conditional target branches');
    const alley = schema.anyOf.find(s=>s.properties['1844-arthur'].enum[0]==='alley')!;
    const unknown = schema.anyOf.find(s=>s.properties['1844-arthur'].enum[0]==='unknown')!;
    expect(alley.required).toEqual(['1844-arthur','1844-operator']);
    expect(alley.properties['1844-operator'].enum).toEqual(['unknown']);
    expect(unknown.required).toEqual(['1844-arthur']);
    expect(unknown.properties['1844-operator']).toBeUndefined();
    const choose = 'trace-carton';
    expect(() => request.parse(result(choose,{'1844-arthur':'alley'}))).toThrow(/unnecessary or inconsistent confrontation/);
    expect(() => request.parse(result(choose,{'1844-arthur':'unknown','1844-operator':'unknown'}))).toThrow(/unnecessary or inconsistent confrontation/);
    const legal = request.parse(result(choose,{'1844-arthur':'alley','1844-operator':'unknown'}));
    const before = e.getNotebook('arthur',null).board;
    e.commit(witnessCommit(cmd,ctx,legal));
    expect(e.getNotebook('arthur',null).board).toEqual({...before,'1844-arthur':'alley','1844-operator':'unknown'});
  });

  it('preserves exact paired evidence when both feeds are presented, not gratuitous withdrawals', async () => {
    const e = await setup(firstBoard);
    const cmd = command('1844-arthur',['panel','alley']);
    const ctx = context(e,cmd);
    expect(ctx.slots['1844-operator']).toEqual(['another person','unknown']);
    const request = prepareTestimony(ctx);
    const schema = placementSchema(request);
    if (!('anyOf' in schema)) throw Error('Expected conditional target branches');
    const alley = schema.anyOf.find(s=>s.properties['1844-arthur'].enum[0]==='alley')!;
    const unknown = schema.anyOf.find(s=>s.properties['1844-arthur'].enum[0]==='unknown')!;
    expect(alley.properties['1844-operator'].enum).toEqual(['another person','unknown']);
    expect(unknown.properties['1844-operator'].enum).toEqual(['another person']);
    expect(unknown.required).toEqual(['1844-arthur']);
    const choose = 'admit-bypass';
    expect(request.parse(result(choose,{'1844-arthur':'unknown','1844-operator':'another person'})).placements['1844-operator']).toBe('another person');
    expect(() => request.parse(result(choose,{'1844-arthur':'unknown','1844-operator':'unknown'}))).toThrow(/unnecessary or inconsistent confrontation/);
    const accepted=request.parse(result(choose,{'1844-arthur':'alley','1844-operator':'another person'}));
    e.commit(witnessCommit(cmd,ctx,accepted));
    expect(e.getNotebook('arthur',null).board).toEqual({...firstBoard,'1844-arthur':'alley','1844-operator':'another person'});
  });
});
