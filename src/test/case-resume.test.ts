import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { caseFile, createBloodEngine } from '@/lib/blood-engine';
import { CASE_SAVE_KEY, caseRulesFingerprint, openCaseJournal, type CaseStorage, type SaveLocation } from '@/lib/case-journal';
import { reportProofExhibits } from '@/lib/report-proof';
import { runInterviewTurn } from '@/lib/minico-client';
import { canStartAsync, canStartNewCase, createInitialState, gameReducer, isCaseClosed, type GameEvent } from '@/state/game-machine';
import { createGameOperations } from '@/state/game-operations';
import type { BoardPlacements } from '@/types/game';

function memoryStorage() {
  const values = new Map<string, string>();
  const storage: CaseStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => { values.delete(key); },
  };
  return { storage, values };
}

const bytes = () => {
  const buffer = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
};
const location: SaveLocation = { route: 'witness', witness: 'arthur', selectedCard: 'accession', selectedCast: 'arthur', introStep: null };
async function engine(storage: CaseStorage) {
  return createBloodEngine({ persistence: { storage, readLocation: () => location, onStatus: vi.fn() } });
}

function onlyWasmFetch() {
  const fetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    if (init?.method === 'POST') throw new Error('Restore must not access Minico');
    return new Response(bytes());
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

function rewriteChecksum(raw: string, mutate: (payload: { commands: unknown[] }) => void): string {
  const envelope = JSON.parse(raw);
  mutate(envelope.payload);
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(JSON.stringify(envelope.payload))) hash = Math.imul(hash ^ byte, 0x01000193);
  envelope.checksum = (hash >>> 0).toString(16).padStart(8, '0');
  return JSON.stringify(envelope);
}

afterEach(() => vi.unstubAllGlobals());

describe('actual WASM save and replay', () => {
  it('retries a transient final-report save without reopening the case or adding another filing', async () => {
    const fetch = onlyWasmFetch();
    const { storage, values } = memoryStorage();
    const reportLocation: SaveLocation = { ...location, route: 'report' };
    let failWrites = false;
    const setItem = storage.setItem;
    const write = vi.fn((key: string, value: string) => {
      if (failWrites) throw new Error('QuotaExceededError');
      setItem(key, value);
    });
    storage.setItem = write;
    const first = await createBloodEngine({ persistence: { storage, readLocation: () => reportLocation, onStatus: vi.fn() } });
    first.search('press');
    first.search('clerk');
    first.saveLocation(reportLocation);
    const checkpoint = values.get(CASE_SAVE_KEY)!;
    const before = JSON.parse(checkpoint).payload;
    expect(before.location).toEqual(reportLocation);
    expect(before.commands).toEqual([{ op: 'search', id: 'press' }, { op: 'search', id: 'clerk' }]);

    failWrites = true;
    const { report } = first.file(['custody']);
    expect(report.filed).toBe(true);
    expect(first.getState().filed).toBe(true);
    expect(first.getResumeInfo().status.kind).toBe('unavailable');
    expect(values.get(CASE_SAVE_KEY)).toBe(checkpoint);
    failWrites = false;

    const failedWriteCount = write.mock.calls.length;
    for (let i = 0; i < 3; i++) first.saveLocation({ ...reportLocation });
    expect(write).toHaveBeenCalledTimes(failedWriteCount);
    expect(values.get(CASE_SAVE_KEY)).toBe(checkpoint);
    const beforeRetry = await engine(storage);
    expect(beforeRetry.getResumeInfo().filedReport).toBeNull();
    expect(beforeRetry.getState().filed).not.toBe(true);

    expect(first.getResumeInfo().status.retryable).toBe(true);
    expect(first.retrySave()).toBe(true);
    expect(first.getResumeInfo().status.kind).toBe('saved');
    expect(write).toHaveBeenCalledTimes(failedWriteCount + 1);
    const persisted = values.get(CASE_SAVE_KEY)!;
    expect(JSON.parse(persisted).payload.commands).toEqual([...before.commands, { op: 'file', findings: ['custody'] }]);
    expect(JSON.parse(persisted).payload.location).toEqual(reportLocation);
    expect(JSON.parse(persisted).payload.rules).toBe(before.rules);
    expect(first.retrySave()).toBe(false);
    expect(values.get(CASE_SAVE_KEY)).toBe(persisted);
    expect(write).toHaveBeenCalledTimes(failedWriteCount + 1);
    const resumed = await engine(storage);
    expect(resumed.getResumeInfo().filedReport).toEqual(report);
    expect(resumed.getState()).toEqual(first.getState());
    expect(fetch.mock.calls.filter(call => call[1]?.method === 'POST')).toHaveLength(0);
  });

  it('resumes and edits a private investigator sketch without generating witness testimony or challenge eligibility', async () => {
    onlyWasmFetch();
    const { storage, values } = memoryStorage();
    const original = await engine(storage);
    const sketch = Object.fromEntries(Object.keys(caseFile.slots).map(slot => [slot, 'unknown'])) as BoardPlacements;
    sketch['1844-arthur'] = 'desk';
    original.saveSketch({ placements: sketch, cards: [] });
    expect(original.getState().statements?.arthur ?? []).toEqual([]);
    expect(original.getState().investigator_sketch).toEqual(sketch);
    let notebook = original.getNotebook('arthur', null);
    expect(notebook.investigatorSketch).toEqual(sketch);
    expect(notebook.board).toEqual({});
    expect(notebook.hasReconstruction).toBe(false);
    expect(notebook.passes).toEqual([]);
    expect(notebook.canRewind).toBe(false);
    expect(notebook.witnesses.find(w => w.id === 'arthur')?.modes).toEqual(['ask', 'reconstruct', 'question']);
    expect(JSON.parse(values.get(CASE_SAVE_KEY)!).payload.commands).toEqual([{ op: 'sketch', cards: [], placements: sketch }]);
    const resumed = await engine(storage);
    expect(resumed.getResumeInfo().restored).toBe(true);
    notebook = resumed.getNotebook('arthur', null);
    const ready = gameReducer(createInitialState(), { type: 'ENGINE_READY', notebook, restored: true });
    expect(ready.draftBoard).toEqual(sketch);
    const edited = { ...sketch, '1844-arthur': 'alley' };
    resumed.saveSketch({ placements: edited, cards: [] });
    expect(resumed.getNotebook('arthur', null).investigatorSketch).toEqual(edited);

    const actual = { ...sketch, '1844-operator': 'inactive' };
    resumed.commit({ op: 'commit', mode: 'reconstruct', id: 'arthur', choice: 'statement', placements: actual, cards: [], stance: 'press' });
    notebook = resumed.getNotebook('arthur', null);
    expect(notebook.board).toEqual(actual);
    expect(notebook.investigatorSketch).toEqual(edited);
    expect(notebook.transcript.arthur).toHaveLength(1);
    expect(notebook.canRewind).toBe(true);
    expect(notebook.witnesses.find(w => w.id === 'arthur')?.modes).toEqual(['ask', 'confront', 'question']);
    resumed.rewind('arthur');
    notebook = resumed.getNotebook('arthur', null);
    expect(notebook.board).toEqual({});
    expect(notebook.investigatorSketch).toEqual(edited);
    expect(notebook.witnesses.find(w => w.id === 'arthur')?.modes).toEqual(['ask', 'reconstruct', 'question']);
    resumed.search('press');
    resumed.search('clerk');
    const { report } = resumed.file(['custody']);
    expect(() => resumed.saveSketch({ placements: sketch, cards: [] })).toThrow(/closed/i);
    const filed = await engine(storage);
    expect(filed.getResumeInfo().restored).toBe(true);
    expect(filed.getResumeInfo().filedReport).toEqual(report);
    expect(filed.getNotebook('arthur', report).investigatorSketch).toEqual(edited);
  });

  it('restores the exact neutral and formal testimony, board, second pass, documents, confidentiality and final report without Minico', async () => {
    const fetch = onlyWasmFetch();
    const { storage, values } = memoryStorage();
    const first = await engine(storage);
    first.commit({ op: 'commit', mode: 'ask', id: 'arthur', stance: 'press', choice: 'statement', question: 'Hello', answer: 'Good morning.', cards: [], placements: {} });
    first.commit({ op: 'commit', mode: 'ask', id: 'arthur', stance: 'press', choice: 'hold-line', question: 'Tell me about your shift.', answer: 'I left the desk.', cards: [], placements: {} });
    const authenticLine = caseFile.witnesses.find(witness => witness.id === 'arthur')!.responses.find(response => response.id === 'hold-line')!.line;
    expect(first.getState().statements?.arthur?.[1].answer).toBe(authenticLine);
    expect(values.get(CASE_SAVE_KEY)).not.toContain('I left the desk.');

    first.search('security');
    const board = Object.fromEntries(Object.keys(caseFile.slots).map(slot => [slot, 'unknown'])) as BoardPlacements;
    board['1844-arthur'] = 'desk';
    first.commit({ op: 'commit', mode: 'reconstruct', choice: 'statement', id: 'arthur', placements: board, cards: ['door'], stance: 'press' });
    first.rewind('arthur');
    first.commit({ op: 'commit', mode: 'reconstruct', choice: 'statement', id: 'arthur', placements: board, cards: [], stance: 'press' });

    first.search('panel');
    first.search('alley');
    first.search('roster');
    first.commit({ op: 'commit', mode: 'question', id: 'june', stance: 'reassure', choice: 'request-privacy', cards: ['panel', 'alley'] });
    first.accept();
    const prior = values.get(CASE_SAVE_KEY);
    expect(() => first.commit({ op: 'commit', mode: 'ask', id: 'arthur', stance: 'press', choice: 'statement', question: 'Hello', answer: 'Good morning.', cards: ['correction'] })).toThrow(/confidential/i);
    expect(values.get(CASE_SAVE_KEY)).toBe(prior);

    first.search('maintenance');
    first.search('annex');
    first.search('crate-11');
    const { report } = first.file(['recovery']);
    first.saveLocation({ ...location, route: 'report', witness: 'june', selectedCard: 'seal' });
    const stateBefore = structuredClone(first.getState());
    const notebookBefore = first.getNotebook('june', report);
    expect(notebookBefore.cards.map(card => card.id)).toEqual(stateBefore.evidence);
    expect(notebookBefore.cards.map(card => card.id)).toEqual([
      'accession', 'program', 'shelf', 'overnight', 'door', 'duty', 'panel', 'alley', 'apprentice-key', 'correction', 'transfer', 'crates', 'seal',
    ]);
    const saved = values.get(CASE_SAVE_KEY)!;
    expect(saved).not.toContain('private_note');
    expect(saved).not.toContain('June Bell\'s signed correction identifies');
    expect(saved).not.toContain('I covered the desk while Arthur fetched');
    expect(() => first.search('press')).toThrow(/closed/i);
    expect(values.get(CASE_SAVE_KEY)).toBe(saved);

    const second = await engine(storage);
    const resume = second.getResumeInfo();
    expect(resume.restored).toBe(true);
    expect(resume.hadProgress).toBe(true);
    expect(resume.filedReport).toEqual(report);
    expect(resume.location).toMatchObject({ route: 'report', witness: 'june', selectedCard: 'seal' });
    expect(second.getState()).toEqual(stateBefore);
    const restoredNotebook = second.getNotebook('june', resume.filedReport);
    expect(restoredNotebook).toEqual(notebookBefore);
    expect(restoredNotebook.cards.map(card => card.id)).toEqual(stateBefore.evidence);
    expect(restoredNotebook.protected).toBe(true);
    expect(fetch.mock.calls.filter((call) => call[1]?.method === 'POST')).toHaveLength(0);
    expect(values.get(CASE_SAVE_KEY)).toBe(saved);

    const app = gameReducer(createInitialState(), { type: 'ENGINE_READY', notebook: second.getNotebook('june', resume.filedReport),
      restored: resume.restored, hadProgress: resume.hadProgress, location: resume.location, saveStatus: resume.status });
    expect(isCaseClosed(app)).toBe(true);
    expect(app.route).toBe('report');
    expect(app.archivedReport).toEqual(report);
    expect(canStartAsync(app)).toBe(false);
    expect(second.clearSavedCase()).toBe(true);
    const fresh = await engine(storage);
    expect(fresh.getResumeInfo().restored).toBe(false);
    expect(fresh.getState().protected).not.toBe(true);
    expect(fresh.getState().filed).not.toBe(true);
    expect(fresh.getState().evidence).toEqual(caseFile.initial);
  });

  it('restores a declined privacy offer, documentary corroboration and a complete public filing', async () => {
    onlyWasmFetch();
    const { storage, values } = memoryStorage();
    const source = await engine(storage);
    for (const lead of ['security', 'panel', 'alley', 'coat-rack', 'roster']) source.search(lead);
    source.commit({ op: 'commit', mode: 'question', id: 'june', stance: 'reassure', choice: 'request-privacy', cards: ['panel', 'alley'] });
    source.decline();
    for (const lead of ['runner', 'maintenance', 'annex', 'crate-11', 'press', 'clerk', 'archive', 'donor']) source.search(lead);
    const findings = caseFile.findings.map(finding => finding.id);
    const draft=source.preview(findings);
    const priorCitations=findings.map(id=>reportProofExhibits(source.getNotebook('arthur',null),draft,id).map(c=>c.id));
    expect(priorCitations).toEqual([['transfer','seal'],['duty','door','panel','alley','urn'],['apprentice-key','panel','alley','runner'],['handoff','bulletin'],['handoff','bulletin','reyes-draft','donor-letter']]);
    const { report } = source.file(findings);
    expect(findings.map(id=>reportProofExhibits(source.getNotebook('arthur',report),report,id).map(c=>c.id))).toEqual(priorCitations);
    expect(report.headline).toHaveLength(findings.length);
    expect(report.private_note ?? '').toBe('');
    const resumed = await engine(storage);
    expect(resumed.getResumeInfo().filedReport).toEqual(report);
    expect(resumed.getState()).toEqual(source.getState());
    expect(resumed.getState().protected).not.toBe(true);
    expect(findings.map(id=>reportProofExhibits(resumed.getNotebook('arthur',report),report,id).map(c=>c.id))).toEqual(priorCitations);

    const saved = values.get(CASE_SAVE_KEY)!;
    const trailing = rewriteChecksum(saved, payload => payload.commands.push({ op: 'search', id: 'security' }));
    values.set(CASE_SAVE_KEY, trailing);
    const blocked = await engine(storage);
    expect(blocked.getResumeInfo().status.kind).toBe('blocked');
    expect(blocked.getState().evidence).toEqual(caseFile.initial);
    expect(values.get(CASE_SAVE_KEY)).toBe(trailing);
  });

  it('does not accept a forged invalid board placement or repeat a second pass from a saved journal', async () => {
    onlyWasmFetch();
    const { storage, values } = memoryStorage();
    const first = await engine(storage);
    const board = Object.fromEntries(Object.keys(caseFile.slots).map(slot => [slot, 'unknown'])) as BoardPlacements;
    first.commit({ op: 'commit', mode: 'reconstruct', choice: 'statement', id: 'arthur', placements: board, cards: [], stance: 'press' });
    first.rewind('arthur');
    const valid = values.get(CASE_SAVE_KEY)!;
    const invalidBoard = rewriteChecksum(valid, payload => {
      const command = payload.commands[0] as { placements: BoardPlacements };
      command.placements['1842-carton'] = 'nonexistent-warehouse';
    });
    values.set(CASE_SAVE_KEY, invalidBoard);
    expect((await engine(storage)).getResumeInfo().status.kind).toBe('blocked');
    const repeat = rewriteChecksum(valid, payload => payload.commands.push({ op: 'rewind', id: 'arthur' }));
    values.set(CASE_SAVE_KEY, repeat);
    const restarted = await engine(storage);
    expect(restarted.getResumeInfo().status.kind).toBe('blocked');
    expect(restarted.getState().second ?? []).toEqual([]);
    expect(values.get(CASE_SAVE_KEY)).toBe(repeat);
  });

  it('preserves and refuses a journal created under the previous client admission policy, even with the same case and WASM', async () => {
    onlyWasmFetch();
    const { storage, values } = memoryStorage();
    const wasm = bytes();
    const currentFingerprint = await caseRulesFingerprint(wasm, caseFile);
    const priorInput = Buffer.concat([
      Buffer.from(JSON.stringify(['the-empty-plinth', 1, 1, caseFile])),
      Buffer.from(wasm),
    ]);
    let previousFingerprint: string;
    if (currentFingerprint.startsWith('sha256-')) {
      previousFingerprint = 'sha256-' + createHash('sha256').update(priorInput).digest('hex');
    } else {
      let hash = 0x811c9dc5;
      for (const byte of priorInput) hash = Math.imul(hash ^ byte, 0x01000193);
      previousFingerprint = 'fnv32-' + (hash >>> 0).toString(16).padStart(8, '0');
    }
    expect(previousFingerprint).not.toBe(currentFingerprint);
    openCaseJournal({ storage, rules: previousFingerprint, caseFile }).append({ op: 'search', id: 'security' }, location);
    const original = values.get(CASE_SAVE_KEY);
    const reopened = await engine(storage);
    expect(reopened.getResumeInfo().status.kind).toBe('blocked');
    expect(reopened.getState().evidence).toEqual(caseFile.initial);
    expect(values.get(CASE_SAVE_KEY)).toBe(original);
  });

  it('rejects a checksum-valid but impossible command without showing a partially restored notebook or replacing its save', async () => {
    onlyWasmFetch();
    const { storage, values } = memoryStorage();
    const first = await engine(storage);
    first.search('security');
    const tampered = rewriteChecksum(values.get(CASE_SAVE_KEY)!, payload => {
      payload.commands.push({ op: 'search', id: 'crate-11' });
    });
    values.set(CASE_SAVE_KEY, tampered);
    const restored = await engine(storage);
    const info = restored.getResumeInfo();
    expect(info.status.kind).toBe('blocked');
    expect(info.restored).toBe(false);
    expect(restored.getState().evidence).toEqual(caseFile.initial);
    expect(values.get(CASE_SAVE_KEY)).toBe(tampered);
    const ready = gameReducer(createInitialState(), { type: 'ENGINE_READY', notebook: restored.getNotebook('arthur', null), saveStatus: info.status });
    expect(canStartAsync(ready)).toBe(false);
    expect(canStartNewCase(ready)).toBe(true);
    expect(restored.clearSavedCase()).toBe(true);
    expect(values.has(CASE_SAVE_KEY)).toBe(false);
  });

  it('checkpoints a committed search even when its UI notebook projection fails', async () => {
    onlyWasmFetch();
    const { storage } = memoryStorage();
    const first = await engine(storage);
    let ui = gameReducer(createInitialState(), { type: 'ENGINE_READY', notebook: first.getNotebook('arthur', null) });
    const failingEngine = { ...first, getNotebook: () => { throw new Error('Projection failure'); } };
    const dispatch = (event: GameEvent) => {
      const next = gameReducer(ui, event);
      if (next === ui) return false;
      ui = next;
      return true;
    };
    const controller = createGameOperations({
      readState: () => ui, dispatch, getEngine: () => failingEngine, interview: vi.fn(), play: vi.fn(),
    });
    expect(await controller.execute({ kind: 'search', leadId: 'security' })).toBe(false);
    expect(ui.notebookRefreshRequired).toBe(true);
    expect(ui.notebook?.cards.some(card => card.id === 'door')).toBe(false);
    const restored = await engine(storage);
    expect(restored.getNotebook('arthur', null).cards.some(card => card.id === 'door')).toBe(true);
    expect(restored.getState()).toEqual(first.getState());
  });

  it('rechecks protected and undisclosed testimony, even if storage checksum is recomputed', async () => {
    onlyWasmFetch();
    const { storage, values } = memoryStorage();
    const first = await engine(storage);
    first.commit({ op: 'commit', mode: 'ask', id: 'arthur', choice: 'statement', question: 'Hello', answer: 'Good morning.' });
    const tampered = rewriteChecksum(values.get(CASE_SAVE_KEY)!, payload => {
      const command = payload.commands[0] as { answer: string };
      command.answer = 'June held the button.';
    });
    values.set(CASE_SAVE_KEY, tampered);
    const restored = await engine(storage);
    expect(restored.getResumeInfo().status.kind).toBe('blocked');
    expect(restored.getState().statements?.arthur ?? []).toEqual([]);
    expect(values.get(CASE_SAVE_KEY)).toBe(tampered);
  });

  it('cancels an actual in-flight model turn without a checkpoint, permits documentary play, and ignores a late transport response', async () => {
    const { storage, values } = memoryStorage();
    let finish!: (response: Response) => void;
    const completion = new Promise<Response>((resolve) => { finish = resolve; });
    const fetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) =>
      init?.method === 'POST' ? completion : new Response(bytes()));
    vi.stubGlobal('fetch', fetch);
    const first = await engine(storage);
    first.search('security');
    const before = values.get(CASE_SAVE_KEY);
    let ui = gameReducer(createInitialState(), { type: 'ENGINE_READY', notebook: first.getNotebook('arthur', null) });
    const dispatch = (event: GameEvent) => {
      const next = gameReducer(ui, event);
      if (next === ui) return false;
      ui = next;
      return true;
    };
    dispatch({ type: 'SET_QUESTION', question: 'Hello' });
    const play = vi.fn();
    const controller = createGameOperations({
      readState: () => ui, dispatch, getEngine: () => first,
      interview: (blood, command, signal) => runInterviewTurn(blood, command, 'http://127.0.0.1:8080', signal),
      play,
    });
    const pending = controller.execute({ kind: 'interview', command: { mode: 'ask', id: 'arthur', stance: 'press', show: [], question: 'Hello', slot: '' } });
    await Promise.resolve();
    expect(fetch.mock.calls.some(call => call[1]?.method === 'POST')).toBe(true);
    const id = ui.activeOperationId!;
    expect(controller.cancelInterview(id)).toBe(true);
    expect(fetch.mock.calls.find(call => call[1]?.method === 'POST')?.[1]?.signal?.aborted).toBe(true);
    expect(values.get(CASE_SAVE_KEY)).toBe(before);
    expect(ui.question).toBe('Hello');
    expect(ui.toast?.type).toBe('info');
    expect(await controller.execute({ kind: 'search', leadId: 'press' })).toBe(true);
    const afterSearch = values.get(CASE_SAVE_KEY);
    finish(new Response(JSON.stringify({ content: JSON.stringify({ option: 'statement', placements: {}, answer: 'Good morning.' }) })));
    expect(await pending).toBe(false);
    expect(play).not.toHaveBeenCalledWith('error');
    expect(values.get(CASE_SAVE_KEY)).toBe(afterSearch);
    const resumed = await engine(storage);
    expect(resumed.getState().statements?.arthur ?? []).toEqual([]);
    expect(resumed.getState().evidence).toContain('door');
    expect(resumed.getState().evidence).toContain('bulletin');
    expect(fetch.mock.calls.filter(call => call[1]?.method === 'POST')).toHaveLength(1);
  });

  it('resumes only already collected and available UI selections; open cases can restart with confirmation', async () => {
    onlyWasmFetch();
    const { storage } = memoryStorage();
    const first = await engine(storage);
    first.search('security');
    first.saveLocation({ ...location, route: 'evidence', witness: 'june', selectedCard: 'seal' });
    const resumed = await engine(storage);
    const info = resumed.getResumeInfo();
    const app = gameReducer(createInitialState(), { type: 'ENGINE_READY', notebook: resumed.getNotebook('arthur', null),
      restored: info.restored, hadProgress: info.hadProgress, location: info.location, saveStatus: info.status });
    expect(app.route).toBe('evidence');
    expect(app.witness).toBe('arthur');
    expect(app.selectedCard).toBe('accession');
    expect(app.introStep).toBeNull();
    expect(app.saveStatus.kind).toBe('saved');
    expect(canStartAsync(app)).toBe(true);
    expect(canStartNewCase(app)).toBe(true);
    const modal = { kind: 'new-case' as const, title: 'Start new?', message: 'Discard old case?', okLabel: 'Start' };
    const pending = gameReducer(app, { type: 'REQUEST_CONFIRM', modal });
    expect(pending.confirmModal).toEqual(modal);
    expect(gameReducer(pending, { type: 'START_OPERATION', id: 1, request: { kind: 'confirm' } })).toBe(pending);
    expect(gameReducer(pending, { type: 'CANCEL_CONFIRM' }).confirmModal).toBeNull();
  });
});
