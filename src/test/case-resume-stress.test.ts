import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { caseFile, createBloodEngine } from '@/lib/blood-engine';
import { CASE_SAVE_KEY, openCaseJournal, type CaseStorage, type JournalCommand, type SaveLocation } from '@/lib/case-journal';

const location: SaveLocation = { route: 'witness', witness: 'arthur', selectedCard: 'accession', selectedCast: 'arthur', introStep: null };
const command: JournalCommand = { op: 'commit', mode: 'ask', id: 'arthur', stance: 'press', cards: [], slot: '', question: 'Hello', choice: 'statement', placements: {}, answer: 'Good morning.' };

function store() {
  const data = new Map<string, string>();
  const storage: CaseStorage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value); },
    removeItem: key => { data.delete(key); },
  };
  return { storage, data };
}

function percentile(samples: number[], p: number): number {
  const ordered = [...samples].sort((a, b) => a - b);
  return Number((ordered[Math.min(ordered.length - 1, Math.ceil(p * ordered.length) - 1)] ?? 0).toFixed(3));
}

afterEach(() => vi.unstubAllGlobals());

describe.runIf(process.env.RUN_AUTOSAVE_STRESS === '1')('autosave stress measurements, opt in', () => {
  it('measures journal CPU checkpoint and actual WASM commit/restore at 20, 100 and 512 actions', async () => {
    const buffer = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
    const wasm = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
    const fetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
      if (init?.method === 'POST') throw new Error('Unexpected Minico call');
      return new Response(wasm);
    });
    vi.stubGlobal('fetch', fetch);
    const results = [];
    for (const count of [20, 100, 512]) {
      const fake = store();
      const journal = openCaseJournal({ storage: fake.storage, rules: 'benchmark', caseFile });
      const checkpointTimes = [];
      for (let index = 0; index < count; index++) {
        const started = performance.now();
        journal.append(command, location);
        checkpointTimes.push(performance.now() - started);
      }
      const actual = store();
      const options = { persistence: { storage: actual.storage, readLocation: () => location, onStatus: vi.fn() } };
      const engine = await createBloodEngine(options);
      const commitTimes = [];
      for (let index = 0; index < count; index++) {
        const started = performance.now();
        engine.commit(command);
        commitTimes.push(performance.now() - started);
      }
      expect(engine.getState().statements?.arthur).toHaveLength(count);
      const saved = actual.data.get(CASE_SAVE_KEY)!;
      const replayTimes = [];
      for (let run = 0; run < 3; run++) {
        const started = performance.now();
        const resumed = await createBloodEngine(options);
        replayTimes.push(performance.now() - started);
        expect(resumed.getState()).toEqual(engine.getState());
        expect(resumed.getResumeInfo().restored).toBe(true);
      }
      results.push({
        actions: count,
        bytes: Buffer.byteLength(saved),
        checkpoint_cpu_with_memory_storage_ms: { p50: percentile(checkpointTimes, 0.5), p95: percentile(checkpointTimes, 0.95), final: Number(checkpointTimes.at(-1)!.toFixed(3)) },
        blood_commit_plus_checkpoint_ms: { p50: percentile(commitTimes, 0.5), p95: percentile(commitTimes, 0.95), final: Number(commitTimes.at(-1)!.toFixed(3)) },
        replay_total_ms: replayTimes.map(time => Number(time.toFixed(3))),
      });
    }
    const record = {
      note: 'Node/Vitest with in-memory storage, real compiled Blood WASM and 3 replays per size. Checkpoint CPU includes JSON and checksum, not physical browser localStorage latency. Replay includes loading/instantiation, compatibility fingerprint, rule and dialogue validation, scheduled yields. No Minico requests.',
      results,
    };
    console.log(JSON.stringify(record, null, 2));
    writeFileSync(fileURLToPath(new URL('../../docs/design-research/autosave-measurements.json', import.meta.url)), JSON.stringify(record, null, 2) + '\n');
  }, 120000);
});
