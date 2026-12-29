import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { caseFile, openBloodWasm } from '@/lib/blood-engine';
import type { CaseCard, EngineInterviewContext, EngineListItem, EngineState, Report } from '@/types/game';

async function investigation() {
  const buf = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
  const run = await openBloodWasm(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const send = <T>(state: EngineState | undefined, command: Record<string, unknown>) =>
    run<T>({ case_file: caseFile, state, command }, 'investigation\n');
  const start = () => send<EngineState>(undefined, { op: 'start' });
  const search = (...leads: string[]) => leads.reduce<EngineState>((state, id) => {
    const next = send<EngineState>(state, { op: 'search', id });
    expect(next.error, `search ${id}`).toBeUndefined();
    return next;
  }, start());
  return { send, search };
}

describe('authored evidence provenance and earned Sato concessions', () => {
  it('makes the independent two-document custody finding self-contained without granting recovery', async () => {
    const { send, search } = await investigation();
    const state = search('press', 'clerk');
    expect(state.evidence?.slice().sort()).toEqual(['accession', 'bulletin', 'handoff', 'program', 'shelf']);
    const acknowledgment = send<CaseCard>(state, { op: 'inspect', id: 'handoff' });
    const bulletin = send<CaseCard>(state, { op: 'inspect', id: 'bulletin' });
    expect(acknowledgment.text).toMatch(/17:40.*TC-1976.*#11.*S-441.*07:42/);
    expect(bulletin.text).toMatch(/TC-1976.*07:55.*08:16/);
    const preview = send<Report>(state, { op: 'preview' });
    expect(preview.available).toEqual(['custody']);
    expect(send<Report>(state, { op: 'file', findings: ['custody'] }).filed).toBe(true);
    for (const id of ['recovery', 'door', 'public-june', 'motive']) {
      expect(send<Report>(state, { op: 'file', findings: [id] }).error).toMatch(/does not establish/);
    }
  });

  it('shows both observable carton marks before inspection verifies the matching object', async () => {
    const { send, search } = await investigation();
    const state = search('security', 'alley');
    const clip = send<CaseCard>(state, { op: 'inspect', id: 'alley' });
    expect(clip.text).toMatch(/double-yellow-taped/);
    expect(clip.text).toContain('FRAGILE-TOP');
    expect(state.evidence).not.toContain('urn');
    expect(send<Report>(state, { op: 'preview' }).available ?? []).not.toContain('door');
    const traced = search('security', 'alley', 'coat-rack');
    const urn = send<CaseCard>(traced, { op: 'inspect', id: 'urn' });
    expect(urn.text).toContain('FRAGILE-TOP');
    expect(urn.text).toContain('4.1 kg');
  });

  it('labels the donor lead by its actual prerequisites, which remain necessary', async () => {
    const { send, search } = await investigation();
    const withoutCopy = search('press', 'archive');
    const withoutObjection = search('press', 'clerk');
    for (const state of [withoutCopy, withoutObjection]) {
      expect(send<EngineListItem[]>(state, { op: 'leads' }).map(lead => lead.id)).not.toContain('donor');
      expect(send<EngineState>(state, { op: 'search', id: 'donor' }).error).toMatch(/not an active lead/);
    }
    const sourcePair = search('press', 'clerk', 'archive');
    const donorLead = send<EngineListItem[]>(sourcePair, { op: 'leads' }).find(lead => lead.id === 'donor');
    expect(donorLead?.label).toMatch(/archive objection and custody acknowledgment/);
    expect(send<Report>(sourcePair, { op: 'preview' }).available).toEqual(['custody']);
    const complete = search('press', 'clerk', 'archive', 'donor');
    expect(send<Report>(complete, { op: 'preview' }).available).toEqual(['custody', 'motive']);
  });

  it('requires the two underlying exhibits be shown together before Sato may formally concede either timing or custody', async () => {
    const { send, search } = await investigation();
    const state = search('press', 'clerk');
    const before = structuredClone(state);
    const cards = ['handoff', 'bulletin'];
    for (const mode of ['question', 'reply', 'ask']) {
      const action = {
        mode, id: 'sato', stance: 'cite-policy',
        ...(mode === 'ask' ? { question: 'Why did you send the bulletin?' } : {}),
      };
      const opts = (shown: string[]) => send<EngineInterviewContext>(state, {
        op: 'context', ...action, cards: shown,
      }).options.map(option => option.id);
      for (const shown of [[], ['bulletin'], ['handoff']]) {
        if (mode === 'reply') {
          expect(send<EngineState>(state, { op: 'context', ...action, cards: shown }).error).toMatch(/Right of reply unavailable/);
        } else {
          expect(opts(shown)).not.toContain('delay-only');
          expect(opts(shown)).not.toContain('sign-custody');
        }
        for (const choice of ['delay-only', 'sign-custody']) {
          const rejected = send<EngineState>(state, {
            op: 'commit', ...action, cards: shown, choice,
          });
          expect(rejected.error).toMatch(/unavailable/);
        }
      }
      expect(opts(cards)).toEqual(expect.arrayContaining(['delay-only', 'sign-custody']));
      const delay = send<EngineState>(state, { op: 'commit', ...action, cards, choice: 'delay-only' });
      expect(delay.error).toBeUndefined();
      expect(delay.statements?.sato?.at(-1)?.line).toContain('after lunch');
      expect(delay.signed ?? []).not.toContain('sato');
      expect(send<Report>(delay, { op: 'preview' }).available).toEqual(['custody']);
      expect(state).toEqual(before);
    }
  });

  it('preserves the original minimal documentary routes for all five findings', async () => {
    const { send, search } = await investigation();
    const routes = {
      recovery: ['maintenance', 'annex', 'crate-11'],
      door: ['security', 'panel', 'alley', 'coat-rack'],
      'public-june': ['security', 'panel', 'alley', 'roster', 'runner'],
      custody: ['press', 'clerk'],
      motive: ['press', 'clerk', 'archive', 'donor'],
    };
    for (const [finding, leads] of Object.entries(routes)) {
      const state = search(...leads);
      expect(send<Report>(state, { op: 'preview' }).available).toContain(finding);
      expect(send<Report>(state, { op: 'file', findings: [finding] }).filed).toBe(true);
    }
  });
});
