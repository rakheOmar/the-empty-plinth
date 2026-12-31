import { describe, expect, it, vi } from 'vitest';
import {
  CASE_SAVE_KEY, MAX_CASE_SAVE_BYTES, MAX_JOURNAL_ACTIONS, normalizeJournalCommand,
  openCaseJournal, type CaseStorage, type JournalCommand, type SaveLocation,
} from '@/lib/case-journal';
import { caseFile } from '@/lib/blood-engine';

export function memoryCaseStorage() {
  const values = new Map<string, string>();
  let fail = false;
  const storage: CaseStorage = {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      if (fail) throw new Error('QuotaExceededError');
      values.set(key, value);
    }),
    removeItem: vi.fn((key: string) => { values.delete(key); }),
  };
  return { storage, values, failWrites: (value: boolean) => { fail = value; } };
}

const location: SaveLocation = { route: 'establishing', witness: 'arthur', selectedCard: 'accession', selectedCast: 'arthur', introStep: 0 };
const search: JournalCommand = { op: 'search', id: 'security' };
const open = (storage: CaseStorage | null, rules = 'rules-v1') => openCaseJournal({ storage, rules, caseFile });

describe('local investigation journal', () => {
  it('writes an atomic envelope and never writes repeated location/status no-ops', () => {
    const { storage } = memoryCaseStorage();
    const journal = open(storage);
    expect(journal.status().kind).toBe('fresh');
    journal.saveLocation(location);
    expect(storage.setItem).toHaveBeenCalledTimes(1);
    journal.saveLocation({ ...location });
    journal.checkConflict();
    expect(storage.setItem).toHaveBeenCalledTimes(1);
    journal.append(search, { ...location, route: 'leads', introStep: null });
    expect(journal.status().kind).toBe('saved');
    const restored = open(storage);
    expect(restored.loaded?.commands).toEqual([search]);
    expect(restored.loaded?.location?.route).toBe('leads');
    expect(storage.setItem).toHaveBeenCalledTimes(2);
  });

  it('retains an accepted command even when optional view metadata is invalid', () => {
    const { storage } = memoryCaseStorage();
    const journal = open(storage);
    journal.saveLocation(location);
    journal.append(search, { ...location, selectedCard: 'unrecognized-widget' });
    expect(open(storage).loaded).toEqual({ commands: [search], location });
  });

  it('never silently overwrites corrupted, incompatible, oversized or otherwise invalid storage', () => {
    const { storage, values } = memoryCaseStorage();
    open(storage).append(search, location);
    const valid = values.get(CASE_SAVE_KEY)!;
    const malformed = valid.replace('"security"', '"press"');
    values.set(CASE_SAVE_KEY, malformed);
    let journal = open(storage);
    expect(journal.status().kind).toBe('blocked');
    expect(journal.retrySave()).toBe(false);
    journal.append({ op: 'search', id: 'press' }, location);
    expect(values.get(CASE_SAVE_KEY)).toBe(malformed);
    values.set(CASE_SAVE_KEY, valid);
    journal = open(storage, 'different-rules');
    expect(journal.status().kind).toBe('blocked');
    journal.saveLocation({ ...location, route: 'evidence' });
    expect(values.get(CASE_SAVE_KEY)).toBe(valid);
    values.set(CASE_SAVE_KEY, 'x'.repeat(MAX_CASE_SAVE_BYTES + 1));
    expect(open(storage).status().kind).toBe('blocked');
    expect(values.get(CASE_SAVE_KEY)?.length).toBe(MAX_CASE_SAVE_BYTES + 1);
    values.set(CASE_SAVE_KEY, '{invalid JSON');
    journal = open(storage);
    expect(journal.status().kind).toBe('blocked');
    values.set('empty-plinth-muted', '1');
    expect(journal.clear()).toBe(true);
    expect(values.has(CASE_SAVE_KEY)).toBe(false);
    expect(values.get('empty-plinth-muted')).toBe('1');
  });

  it('preserves the last checkpoint on quota failure and retries the full journal on later successful mutations', () => {
    const { storage, values, failWrites } = memoryCaseStorage();
    const journal = open(storage);
    journal.append(search, location);
    const first = values.get(CASE_SAVE_KEY);
    failWrites(true);
    journal.append({ op: 'search', id: 'panel' }, location);
    expect(journal.status().kind).toBe('unavailable');
    expect(values.get(CASE_SAVE_KEY)).toBe(first);
    failWrites(false);
    journal.append({ op: 'search', id: 'alley' }, location);
    expect(journal.status().kind).toBe('saved');
    expect(open(storage).loaded?.commands).toEqual([search, { op: 'search', id: 'panel' }, { op: 'search', id: 'alley' }]);
  });

  it('never retries an unconfirmed write over a newer tab checkpoint', () => {
    const { storage, values, failWrites } = memoryCaseStorage();
    const first = open(storage);
    first.append(search, location);
    const other = open(storage);
    failWrites(true);
    first.append({ op: 'search', id: 'panel' }, location);
    expect(first.status()).toMatchObject({ kind: 'unavailable', retryable: true });
    failWrites(false);
    other.append({ op: 'search', id: 'press' }, location);
    const latest = values.get(CASE_SAVE_KEY);
    const writes = vi.mocked(storage.setItem).mock.calls.length;
    expect(first.retrySave()).toBe(false);
    expect(first.status().kind).toBe('conflict');
    expect(first.status().retryable).toBeUndefined();
    expect(first.retrySave()).toBe(false);
    expect(values.get(CASE_SAVE_KEY)).toBe(latest);
    expect(storage.setItem).toHaveBeenCalledTimes(writes);
  });

  it.each([false, true])('rechecks an ambiguous successful write before retry (newer tab: %s)', newerTab => {
    const { storage, values } = memoryCaseStorage();
    const get = storage.getItem;
    const set = storage.setItem;
    let failReadback = true;
    let nextReadFails = false;
    storage.getItem = (key) => {
      if (nextReadFails) {
        nextReadFails = false;
        throw new Error('Storage read interrupted');
      }
      return get(key);
    };
    storage.setItem = vi.fn((key, raw) => {
      set(key, raw);
      if (failReadback) {
        failReadback = false;
        nextReadFails = true;
      }
    });
    const journal = open(storage);
    journal.append(search, location);
    const written = values.get(CASE_SAVE_KEY)!;
    expect(JSON.parse(written).payload.commands).toEqual([search]);
    expect(journal.status()).toMatchObject({ kind: 'unavailable', retryable: true });
    expect(journal.status().message).toContain('could not be confirmed');
    if (newerTab) open(storage).append({ op: 'search', id: 'press' }, location);
    const prior = values.get(CASE_SAVE_KEY)!;
    const writes = vi.mocked(storage.setItem).mock.calls.length;
    expect(journal.retrySave()).toBe(!newerTab);
    expect(journal.status().kind).toBe(newerTab ? 'conflict' : 'saved');
    expect(storage.setItem).toHaveBeenCalledTimes(writes + (newerTab ? 0 : 1));
    if (newerTab) expect(values.get(CASE_SAVE_KEY)).toBe(prior);
    else expect(open(storage).loaded?.commands).toEqual([search]);
    expect(journal.retrySave()).toBe(false);
  });

  it('retries when checking a known slot temporarily fails before writing', () => {
    const { storage, values } = memoryCaseStorage();
    let failReads = false;
    const get = storage.getItem;
    storage.getItem = (key) => {
      if (failReads) throw new Error('Storage read interrupted');
      return get(key);
    };
    const journal = open(storage);
    journal.append(search, location);
    const prior = values.get(CASE_SAVE_KEY);
    failReads = true;
    journal.append({ op: 'search', id: 'panel' }, location);
    expect(journal.status()).toMatchObject({ kind: 'unavailable', retryable: true });
    expect(journal.retrySave()).toBe(false);
    expect(values.get(CASE_SAVE_KEY)).toBe(prior);
    expect(storage.setItem).toHaveBeenCalledTimes(1);
    failReads = false;
    expect(journal.retrySave()).toBe(true);
    expect(storage.setItem).toHaveBeenCalledTimes(2);
    expect(open(storage).loaded?.commands).toEqual([search, { op: 'search', id: 'panel' }]);
  });

  it('does not mark a replay saved if its final slot verification was interrupted', () => {
    const { storage, values } = memoryCaseStorage();
    open(storage).append(search, location);
    const prior = values.get(CASE_SAVE_KEY);
    const reopened = open(storage);
    const get = storage.getItem;
    storage.getItem = () => { throw new Error('Storage read interrupted'); };
    reopened.checkConflict();
    reopened.markRestored();
    expect(reopened.status()).toMatchObject({ kind: 'unavailable', retryable: true });
    expect(values.get(CASE_SAVE_KEY)).toBe(prior);
    storage.getItem = get;
    expect(reopened.retrySave()).toBe(true);
    expect(open(storage).loaded?.commands).toEqual([search]);
  });

  it('does not retry a slot that could not be read on initialization or a disabled journal', () => {
    const { storage, values } = memoryCaseStorage();
    const get = storage.getItem;
    storage.getItem = () => { throw new Error('Storage denied'); };
    const unknown = open(storage);
    storage.getItem = get;
    expect(unknown.status().retryable).toBeUndefined();
    unknown.append(search, location);
    expect(unknown.retrySave()).toBe(false);
    expect(values.has(CASE_SAVE_KEY)).toBe(false);
    expect(storage.setItem).not.toHaveBeenCalled();
    const disabled = open(storage);
    disabled.append(search, location);
    const prior = values.get(CASE_SAVE_KEY);
    disabled.disable('Invalid accepted action');
    expect(disabled.status().retryable).toBeUndefined();
    expect(disabled.retrySave()).toBe(false);
    expect(values.get(CASE_SAVE_KEY)).toBe(prior);
    expect(storage.setItem).toHaveBeenCalledTimes(1);
  });

  it('detects a stale tab and does not replace or clear the newer checkpoint', () => {
    const { storage, values } = memoryCaseStorage();
    const first = open(storage);
    const stale = open(storage);
    first.append(search, location);
    const latest = values.get(CASE_SAVE_KEY);
    stale.append({ op: 'search', id: 'press' }, location);
    expect(stale.status().kind).toBe('conflict');
    expect(stale.clear()).toBe(false);
    expect(values.get(CASE_SAVE_KEY)).toBe(latest);
    expect(first.clear()).toBe(true);
    expect(values.has(CASE_SAVE_KEY)).toBe(false);
  });

  it('allows an in-memory case when storage is denied', () => {
    const journal = open(null);
    journal.append(search, location);
    expect(journal.status().kind).toBe('unavailable');
    expect(journal.status().retryable).toBeUndefined();
    expect(journal.retrySave()).toBe(false);
    expect(journal.clear()).toBe(true);
  });

  it('caps a long journal without silently replacing the last recoverable checkpoint', () => {
    const { storage, values } = memoryCaseStorage();
    const journal = open(storage);
    for (let index = 0; index < MAX_JOURNAL_ACTIONS; index++) journal.append(search, location);
    const prior = values.get(CASE_SAVE_KEY);
    expect(open(storage).loaded?.commands).toHaveLength(MAX_JOURNAL_ACTIONS);
    journal.append(search, location);
    expect(journal.status().kind).toBe('unavailable');
    expect(values.get(CASE_SAVE_KEY)).toBe(prior);
    journal.saveLocation({ ...location, route: 'report' });
    expect(journal.status().retryable).toBeUndefined();
    expect(journal.retrySave()).toBe(false);
    expect(values.get(CASE_SAVE_KEY)).toBe(prior);
  });

  it('rejects unknown commands, unknown sources, fields, malformed modes and invalid types', () => {
    const bad = [
      { op: 'start' },
      { op: 'search', id: 'missing' },
      { op: 'file', findings: [] },
      { op: 'file', findings: ['wrong-finding'] },
      { op: 'accept', protected: true },
      { op: 'commit', id: 'arthur', mode: 'ask', choice: 'statement', question: 'Hello', cards: null },
      { op: 'commit', id: 'arthur', mode: 'ask', choice: 'invented-tactic', question: 'Hello' },
      { op: 'commit', id: 'arthur', mode: 'confront', choice: 'statement' },
      { op: 'commit', id: 'arthur', mode: 'ask', choice: 'statement', question: '😀'.repeat(126) },
    ];
    for (const command of bad) expect(() => normalizeJournalCommand(command, caseFile)).toThrow();
  });
});
