import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExhibitPairView } from '@/components/EvidenceView';
import { createBloodEngine } from '@/lib/blood-engine';
import { getClaimTestPair, readClaimTest } from '@/lib/claim-test';
import { getExhibitPairAction } from '@/lib/evidence-comparison';
import type { Notebook } from '@/types/game';

async function realCase() {
  const buffer = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
  const bytes = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  vi.stubGlobal('fetch', async () => new Response(bytes));
  return createBloodEngine();
}

function renderPair(notebook: Notebook, firstId: string, secondId: string, closed = false) {
  return renderToStaticMarkup(createElement(ExhibitPairView, {
    notebook, firstId, secondId, closed, busy: false, witness: 'arthur', onPreparePair: vi.fn(),
  }));
}

function reading(notebook: Notebook, firstId: string, secondId: string) {
  const pair = getClaimTestPair(notebook, firstId, secondId);
  expect(pair).not.toBeNull();
  return readClaimTest(pair!);
}

describe('optional sourced claim check', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('offers an ungraded scratchpad only for two collected records and does not disclose a reading or uncollected evidence before reveal', async () => {
    const engine = await realCase();
    const initial = engine.getNotebook('arthur', null);
    expect(getClaimTestPair(initial, 'duty', 'accession')).toBeNull();
    expect(renderPair(initial, 'accession', 'program')).not.toContain('Test a claim');
    engine.search('security');
    const notebook = engine.getNotebook('arthur', null);
    const html = renderPair(notebook, 'duty', 'door');
    expect(html).toContain('Test a claim');
    expect(html).toContain('Investigator’s scratchpad');
    expect(html).toContain('Conflicts with the claim');
    expect(html).toContain('Does not settle the claim');
    expect(html).toMatch(/<button[^>]+disabled=""[^>]*>Compare my reading with the records<\/button>/);
    expect(html).not.toContain('Documentary reading');
    expect(html).not.toContain('It does not establish whether Arthur left the desk.');
    expect(html).not.toContain('Synchronized exterior footage');
    expect(html).not.toContain('Coat-rack carton and receipt');
    expect(getClaimTestPair(notebook, 'duty', 'alley')).toBeNull();
    expect(getClaimTestPair(notebook, 'duty', 'duty')).toBeNull();
    expect(getClaimTestPair(notebook, 'duty', 'unknown')).toBeNull();
    expect(getClaimTestPair(notebook, 'overnight', 'door')).toBeNull();
    expect(html).toContain('Start question with both records');
  });

  it('distinguishes a badge entry from a visual identification and does not manufacture a finding or witness response', async () => {
    const engine = await realCase();
    engine.search('security');
    let notebook = engine.getNotebook('arthur', null);
    const door = reading(notebook, 'duty', 'door');
    expect(door.relation).toBe('unsettled');
    expect(door.text).toContain('does not identify its bearer');
    expect(door.text).not.toContain('van');
    expect(reading(notebook, 'door', 'duty')).toEqual(door);
    for (const lead of ['panel', 'alley']) engine.search(lead);
    notebook = engine.getNotebook('arthur', null);
    const snapshot = engine.getState();
    const before = structuredClone(notebook);
    const alley = reading(notebook, 'duty', 'alley');
    expect(alley.relation).toBe('conflicts');
    expect(alley.text).toContain('Arthur outside at 18:42');
    expect(alley.text).toContain('does not establish what happened to the capsule');
    expect(reading(notebook, 'alley', 'duty')).toEqual(alley);
    expect(reading(notebook, 'duty', 'panel').relation).toBe('unsettled');
    expect(notebook.findings.find(f => f.id === 'door')?.available).toBe(false);
    expect(notebook.transcript.arthur).toEqual([]);
    expect(engine.getState()).toEqual(snapshot);
    expect(notebook).toEqual(before);
    engine.search('coat-rack');
    expect(engine.getNotebook('arthur', null).findings.find(f => f.id === 'door')?.available).toBe(true);
  });

  it('distinguishes the transfer from Sato’s earlier acknowledgment, and physical inspection from chronology', async () => {
    const engine = await realCase();
    engine.search('press');
    let notebook = engine.getNotebook('sato', null);
    expect(getClaimTestPair(notebook, 'bulletin', 'transfer')).toBeNull();
    expect(getClaimTestPair(notebook, 'bulletin', 'handoff')).toBeNull();
    engine.search('maintenance');
    notebook = engine.getNotebook('sato', null);
    const transfer = reading(notebook, 'bulletin', 'transfer');
    expect(transfer.relation).toBe('conflicts');
    expect(transfer.text).toContain('before Arthur’s shift');
    expect(transfer.text).toContain('in tension with');
    expect(transfer.text).toContain('does not rule out a later movement');
    expect(transfer.text).toContain('or establish what Sato knew');
    expect(transfer.text).toContain('physically verify the capsule’s present location');
    expect(transfer.text).not.toContain('07:42');
    expect(notebook.findings.find(f => f.id === 'custody')?.available).toBe(false);
    engine.search('clerk');
    engine.search('crate-11');
    notebook = engine.getNotebook('sato', null);
    const snapshot = engine.getState();
    const handoff = reading(notebook, 'handoff', 'bulletin');
    expect(handoff.relation).toBe('conflicts');
    expect(handoff.text).toContain('07:42');
    expect(handoff.text).toContain('07:55');
    expect(handoff.text).toContain('TC-1976 vanished on Arthur’s shift');
    expect(handoff.text).toContain('in tension with');
    expect(handoff.text).toContain('does not rule out a later movement');
    expect(handoff.text).toContain('physically verify the capsule’s present location');
    expect(handoff.text).toContain('or establish what Sato personally saw or intended');
    expect(reading(notebook, 'bulletin', 'handoff')).toEqual(handoff);
    const inspected = reading(notebook, 'seal', 'bulletin');
    expect(inspected.relation).toBe('unsettled');
    expect(inspected.text).toContain('does not establish when');
    expect(inspected.text).not.toContain('07:42');
    expect(getExhibitPairAction(notebook, 'bulletin', 'handoff', 'arthur')).toMatchObject({ kind: 'specific', witnessId: 'sato', mode: 'reply' });
    expect(notebook.transcript.sato).toEqual([]);
    expect(engine.getState()).toEqual(snapshot);
  });

  it('leaves unrelated pairs, confidentiality and filed evidence unchanged', async () => {
    const engine = await realCase();
    engine.search('security');
    const notebook = engine.getNotebook('arthur', null);
    expect(reading(notebook, 'duty', 'accession')).toMatchObject({ relation: 'unsettled' });
    const withPrivate: Notebook = { ...notebook, protected: true, cards: [...notebook.cards, { id: 'correction', title: 'Private personnel correction', text: 'Private signed material.', facts: [] }] };
    expect(getClaimTestPair(withPrivate, 'duty', 'correction')).toBeNull();
    const privateHtml = renderPair(withPrivate, 'correction', 'duty');
    expect(privateHtml).toContain('Private signed material.');
    expect(privateHtml).not.toContain('Test a claim');
    expect(privateHtml).not.toContain('Start question with both records');
    const filed = { ...notebook, filed: true };
    expect(getClaimTestPair(filed, 'duty', 'door')).toBeNull();
    expect(renderPair(filed, 'duty', 'door', true)).not.toContain('Test a claim');
    expect(renderPair(notebook, 'duty', 'door', true)).not.toContain('Test a claim');
    engine.search('press');
    const bothClaims = engine.getNotebook('arthur', null);
    for (const [first, second] of [['duty', 'bulletin'], ['bulletin', 'duty']]) {
      expect(getClaimTestPair(bothClaims, first, second)).toBeNull();
      const html = renderPair(bothClaims, first, second);
      expect(html).not.toContain('Test a claim');
      expect(html).toContain('Signed duty sheet');
      expect(html).toContain('Reporter&#x27;s bulletin copy');
      expect(html).toContain('Start question with both records');
    }
  });
});
