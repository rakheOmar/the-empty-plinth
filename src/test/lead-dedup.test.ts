import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { caseFile, openBloodWasm } from '@/lib/blood-engine';
import type { CaseFile, EngineListItem, EngineState, Report } from '@/types/game';

async function investigation(fixture: CaseFile = caseFile) {
  const buf = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
  const run = await openBloodWasm(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const send = <T>(state: EngineState | undefined, command: Record<string, unknown>) =>
    run<T>({ case_file: fixture, state, command }, 'investigation\n');
  const start = () => send<EngineState>(undefined, { op: 'start' });
  const search = (state: EngineState, ...leads: string[]) => leads.reduce<EngineState>((current, id) => {
    const next = send<EngineState>(current, { op: 'search', id });
    expect(next.error, 'search ' + id).toBeUndefined();
    return next;
  }, state);
  const open = (state: EngineState) => send<EngineListItem[]>(state, { op: 'leads' }).map(lead => lead.id);
  function runnerTip(state: EngineState) {
    const next = send<EngineState>(state, {
      op: 'commit', id: 'june', mode: 'question', choice: 'point-to-runner',
      cards: ['apprentice-key'], stance: 'press',
    });
    expect(next.error).toBeUndefined();
    expect(next.tips).toContain('runner-tip');
    return next;
  }
  return { send, start, search, open, runnerTip };
}

describe('alternate routes retire from the open leads list, not the historical command surface', () => {
  it('hides the documentary runner lead if June already led the player directly to the same card', async () => {
    const { send, start, search, open, runnerTip } = await investigation();
    const setup = search(start(), 'security', 'panel', 'roster');
    const tipped = runnerTip(setup);
    expect(open(tipped)).toContain('runner-tip');
    expect(open(tipped)).not.toContain('runner');

    const interviewed = search(tipped, 'runner-tip');
    expect(interviewed.evidence).toContain('runner');
    expect(send<Report>(interviewed, { op: 'preview' }).available ?? []).not.toContain('public-june');

    const corroborated = search(interviewed, 'alley');
    expect(open(corroborated)).not.toContain('runner');
    expect(open(corroborated)).not.toContain('runner-tip');
    expect(send<Report>(corroborated, { op: 'preview' }).available).toContain('public-june');

    const legacy = search(corroborated, 'runner');
    expect(legacy.evidence).toEqual(corroborated.evidence);
    expect(legacy.leads).toContain('runner');
    expect(search(legacy, 'runner')).toEqual(legacy);
  });

  it('hides the witness tip lead when the runner record was acquired first via the timeline', async () => {
    const { send, start, search, open, runnerTip } = await investigation();
    const records = search(start(), 'security', 'panel', 'alley', 'roster');
    const bothRoutes = runnerTip(records);
    expect(open(bothRoutes)).toEqual(expect.arrayContaining(['runner', 'runner-tip']));

    const documentary = search(records, 'runner');
    const laterTip = runnerTip(documentary);
    expect(open(laterTip)).not.toContain('runner');
    expect(open(laterTip)).not.toContain('runner-tip');
    expect(send<Report>(laterTip, { op: 'preview' }).available).toContain('public-june');

    const legacy = search(laterTip, 'runner-tip');
    expect(legacy.evidence).toEqual(laterTip.evidence);
    expect(legacy.leads).toContain('runner-tip');
    expect(search(legacy, 'runner-tip')).toEqual(legacy);

    const firstRoute = search(bothRoutes, 'runner');
    expect(open(firstRoute)).not.toContain('runner-tip');
  });

  it('retains a partially collected multi-card reward and hides only fully acquired nonempty rewards', async () => {
    const fixture = structuredClone(caseFile);
    fixture.initial.push('door');
    fixture.leads.push({ id: 'test-empty', label: 'No exhibit reward', cards: [], needs: [], any: [] });
    const { start, open, search } = await investigation(fixture);
    const initial = start();
    expect(open(initial)).toContain('security');
    expect(open(initial)).toContain('test-empty');

    const partiallyAcquired = { ...initial, evidence: [...(initial.evidence ?? []), 'overnight'], tips: ['duty'] };
    expect(open(partiallyAcquired)).toContain('security');
    const complete = search(partiallyAcquired, 'security');
    expect(complete.evidence).toContain('duty');
    expect(complete.evidence?.filter(id => id === 'door')).toHaveLength(1);

    const alreadyOwned = { ...initial, evidence: [...(initial.evidence ?? []), 'overnight', 'duty'] };
    expect(open(alreadyOwned)).not.toContain('security');
    expect(open(alreadyOwned)).toContain('test-empty');

    const legacy = search(alreadyOwned, 'security');
    expect(legacy.evidence).toEqual(alreadyOwned.evidence);
    expect(search(legacy, 'security')).toEqual(legacy);
    expect(open(search(alreadyOwned, 'test-empty'))).not.toContain('test-empty');
  });
});
