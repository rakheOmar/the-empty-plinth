import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { expect, it, vi } from 'vitest';
import { createBloodEngine } from '@/lib/blood-engine';
import { CASE_SAVE_KEY, MAX_JOURNAL_ACTIONS, MAX_CASE_SAVE_BYTES, type CaseStorage, type SaveLocation } from '@/lib/case-journal';
import { compareVerbalRecords } from '@/lib/pass-comparison';
import { InterviewView } from '@/components/InterviewView';
import { CompareView } from '@/components/CompareView';
import { TooltipProvider } from '@/components/ui/tooltip';

const out = process.env.STRESS_DIR;
if (!out) throw new Error('Set an explicit STRESS_DIR for the isolated benchmark.');
mkdirSync(out, { recursive: true });
const wasm = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
const bytes = wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength);
const location: SaveLocation = { route: 'compare', witness: 'arthur', selectedCard: 'accession', selectedCast: 'arthur', introStep: null };
const bytesIn = (text: string) => Buffer.byteLength(text, 'utf8');
const stats = (times: number[]) => {
  const sorted = [...times].sort((a, b) => a - b);
  return { rawMs: times, medianMs: sorted[Math.floor(sorted.length / 2)], minMs: sorted[0], maxMs: sorted.at(-1) };
};
const measure = <T>(fn: () => T, repeats = 7) => {
  fn();
  const times: number[] = [];
  let value!: T;
  for (let i = 0; i < repeats; i++) {
    const start = performance.now();
    value = fn();
    times.push(performance.now() - start);
  }
  return { ...stats(times), value };
};
const markupInfo = (markup: string) => ({
  htmlBytes: bytesIn(markup),
  serializedElements: [...markup.matchAll(/<[a-z][a-z0-9:-]*(?=[\s/>])/gi)].length,
});
const noop = () => {};

const answer1 = 'I can only speak to my own recollection. The records we have examined are worth checking carefully; I do not want to add assumptions to what I have already said about my account.';
const answer2 = 'I can only speak to what I recall. Please check the records carefully and separate what the exhibits show from my recollection; I do not want to add assumptions to my earlier account.';
const question = (index: number) => `For record ${String(index + 1).padStart(3, '0')}, what can you tell me about your own account?`;

function makeStorage() {
  const values = new Map<string, string>();
  const storage: CaseStorage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value); }, removeItem: key => { values.delete(key); } };
  return { values, storage };
}
const engineFor = (storage: CaseStorage) => createBloodEngine({ persistence: { storage, readLocation: () => location, onStatus: noop } });

it('measures actual legal deterministic stress histories at 20, 100 and the 512-action journal limit', async () => {
  const fetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    if (init?.method === 'POST') throw new Error('No model calls in the deterministic stress fixture.');
    return new Response(bytes);
  });
  vi.stubGlobal('fetch', fetch);
  const results: unknown[] = [];
  try {
    for (const actions of [20, 100, MAX_JOURNAL_ACTIONS]) {
      const { storage, values } = makeStorage();
      const makeStart = performance.now();
      const engine = await engineFor(storage);
      const firstCount = Math.floor((actions - 1) / 2);
      const secondCount = actions - firstCount - 1;
      const ask = (index: number, pass: 1 | 2) => engine.commit({
        op: 'commit', mode: 'ask', id: 'arthur', stance: 'reassure', cards: ['accession', 'program'], slot: '',
        question: question(index), answer: pass === 2 && index % 2 === 0 ? answer2 : answer1, choice: 'statement',
      });
      for (let i = 0; i < firstCount; i++) ask(i, 1);
      engine.rewind('arthur');
      for (let i = 0; i < secondCount; i++) ask(i, 2);
      engine.saveLocation(location);
      const generationMs = performance.now() - makeStart;
      const saved = values.get(CASE_SAVE_KEY)!;
      expect(bytesIn(saved)).toBeLessThan(MAX_CASE_SAVE_BYTES);
      expect(JSON.parse(saved).payload.commands).toHaveLength(actions);
      expect(engine.getState().statements!.arthur).toHaveLength(actions - 1);
      writeFileSync(resolve(out, `deterministic-stress-${actions}-actions-save.json`), saved);

      const restoreStart = performance.now();
      const restored = await engineFor(storage);
      const restoreMs = performance.now() - restoreStart;
      expect(restored.getResumeInfo().restored).toBe(true);
      expect(restored.getResumeInfo().status.kind).toBe('saved');
      expect(restored.getState().statements!.arthur).toEqual(engine.getState().statements!.arthur);
      const projection = measure(() => restored.getNotebook('arthur', null));
      const notebook = projection.value;
      const comparison = measure(() => compareVerbalRecords(notebook.transcript.arthur, 'arthur'), 15);
      expect(comparison.value.matched).toHaveLength(firstCount);
      expect(comparison.value.firstCount + comparison.value.secondCount).toBe(actions - 1);

      const interview = measure(() => renderToStaticMarkup(createElement(TooltipProvider, null, createElement(InterviewView, {
        notebook, witness: 'arthur', busy: false, interviewBusy: false, canRetry: false,
        modelHealth: 'offline', onSelectWitness: noop, onPrepareQuestion: noop, onOpenLeads: noop, onFollowReferral: noop,
        onRequestAccept: noop, onRequestDecline: noop, onRetry: noop,
      }))));
      const passes = measure(() => renderToStaticMarkup(createElement(CompareView, {
        notebook, witness: 'arthur', busy: false, onOpenBoard: noop, onRequestRewind: noop,
      })));
      expect((interview.value.match(/class="thread-turn interview-record-entry"/g) ?? []).length).toBe(actions - 1);
      expect((passes.value.match(/class="verbal-pass-pair"/g) ?? []).length).toBe(firstCount);
      const { value: _projected, ...projectionTimes } = projection;
      const { value: _comparison, ...comparisonTimes } = comparison;
      const { value: interviewMarkup, ...interviewTimes } = interview;
      const { value: passesMarkup, ...passesTimes } = passes;
      const result = {
        actions, records: actions - 1, matchedPairs: firstCount,
        label: 'Deterministic legal fixture, not a model conversation.',
        answerBytes: [bytesIn(answer1), bytesIn(answer2)], questionBytes: bytesIn(question(actions)),
        savedBytes: bytesIn(saved), engineStateBytes: bytesIn(JSON.stringify(restored.getState())),
        projectedBytes: bytesIn(JSON.stringify(notebook)), generationMs, restoreMs,
        projection: projectionTimes, comparison: comparisonTimes,
        interview: { ...interviewTimes, ...markupInfo(interviewMarkup) },
        passes: { ...passesTimes, ...markupInfo(passesMarkup) },
      };
      results.push(result);
      writeFileSync(resolve(out, 'raw-stress.json'), JSON.stringify(results, null, 2));
      console.log(JSON.stringify(result));
    }
    expect(fetch).toHaveBeenCalledTimes(6);
  } finally {
    vi.unstubAllGlobals();
  }
}, 120000);
