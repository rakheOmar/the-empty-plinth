import { ALL_SLOT_IDS, CAST_ROSTER, isNavRoute } from '@/lib/constants';
import type {
  BoardPlacements, CaseFile, CastId, InterviewMode, NavRoute, SlotId, Stance, WitnessId,
} from '@/types/game';

export const CASE_SAVE_KEY = 'empty-plinth:case-v1';
export const CASE_SAVE_VERSION = 1;
const CASE_ID = 'the-empty-plinth';
// Change this when client-side dialogue/proof admission changes incompatibly.
const JOURNAL_POLICY_VERSION = 4;
export const MAX_JOURNAL_ACTIONS = 512;
export const MAX_CASE_SAVE_BYTES = 768 * 1024;

const encoder = new TextEncoder();
const witnessIds: readonly WitnessId[] = ['arthur', 'june', 'sato'];
const modes: readonly InterviewMode[] = ['ask', 'reconstruct', 'question', 'confront', 'reply'];
const stances: readonly Stance[] = ['press', 'reassure', 'cite-policy'];

export interface SaveLocation {
  route: NavRoute;
  witness: WitnessId;
  selectedCard: string;
  selectedCast: CastId;
  introStep: 0 | 1 | 2 | null;
}

export type CaseSaveStatus = {
  kind: 'checking' | 'fresh' | 'saved' | 'unavailable' | 'blocked' | 'conflict';
  message: string;
  retryable?: true;
};

export type JournalCommit = {
  op: 'commit';
  mode: InterviewMode;
  id: WitnessId;
  stance: Stance;
  cards: string[];
  slot: SlotId | '';
  question: string;
  choice: string;
  placements: BoardPlacements;
  answer: string;
};

export type JournalCommand =
  | { op: 'search'; id: string }
  | { op: 'sketch'; cards: string[]; placements: BoardPlacements }
  | { op: 'rewind'; id: WitnessId }
  | { op: 'accept' }
  | { op: 'decline' }
  | { op: 'file'; findings: string[] }
  | JournalCommit;

interface SavePayload {
  version: number;
  caseId: string;
  rules: string;
  revision: number;
  commands: JournalCommand[];
  location: SaveLocation | null;
}

export interface LoadedCase {
  commands: JournalCommand[];
  location: SaveLocation | null;
}

export interface CaseStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const CHECKING_SAVE: CaseSaveStatus = { kind: 'checking', message: 'Checking local case file' };

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function keysAllowed(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

function known<T extends string>(value: unknown, values: readonly T[]): value is T {
  return typeof value === 'string' && values.some((candidate) => candidate === value);
}

function knownList(value: unknown, values: readonly string[]): value is string[] {
  return Array.isArray(value) && value.length <= values.length &&
    value.every((id) => known(id, values)) && new Set(value).size === value.length;
}

function textWithin(value: unknown, bytes: number): value is string {
  return typeof value === 'string' && value.length <= bytes && encoder.encode(value).byteLength <= bytes;
}

function invalid(): never {
  throw new Error('Invalid investigation save.');
}

/** Normalize only the commands that may alter a case. Blood still validates every transition. */
export function normalizeJournalCommand(value: unknown, caseFile: CaseFile): JournalCommand {
  if (!record(value)) return invalid();
  const { op, id } = value;
  if (op === 'search' && keysAllowed(value, ['op', 'id']) && known(id, caseFile.leads.map((lead) => lead.id))) {
    return { op, id };
  }
  if (op === 'rewind' && keysAllowed(value, ['op', 'id']) && known(id, witnessIds)) return { op, id };
  if ((op === 'accept' || op === 'decline') && keysAllowed(value, ['op'])) return { op };
  if (op === 'file' && keysAllowed(value, ['op', 'findings']) &&
      knownList(value.findings, caseFile.findings.map((finding) => finding.id)) && value.findings.length > 0) {
    return { op, findings: [...value.findings] };
  }
  if (op === 'sketch' && keysAllowed(value, ['op', 'cards', 'placements'])) {
    const { cards, placements } = value;
    if (!knownList(cards, caseFile.cards.map(card => card.id)) || !record(placements) ||
        Object.keys(placements).length !== ALL_SLOT_IDS.length ||
        !ALL_SLOT_IDS.every(slot => known(placements[slot], caseFile.slots[slot])) ||
        !ALL_SLOT_IDS.some(slot => placements[slot] !== 'unknown')) return invalid();
    return { op, cards: [...cards], placements: { ...placements } as BoardPlacements };
  }
  if (op !== 'commit' || !keysAllowed(value, ['op', 'mode', 'id', 'stance', 'cards', 'slot', 'question', 'choice', 'placements', 'answer'])) return invalid();

  const { mode, choice } = value;
  const stance = value.stance === undefined ? 'press' : value.stance;
  const cards = value.cards === undefined ? [] : value.cards;
  const slot = value.slot === undefined ? '' : value.slot;
  const question = value.question === undefined ? '' : value.question;
  const answer = value.answer === undefined ? '' : value.answer;
  const placements = value.placements === undefined ? {} : value.placements;
  if (!known(id, witnessIds) || !known(mode, modes) || !known(stance, stances) ||
      !knownList(cards, caseFile.cards.map((card) => card.id)) ||
      !(slot === '' || known(slot, ALL_SLOT_IDS)) ||
      (mode === 'confront' ? slot === '' : slot !== '') ||
      !textWithin(question, 500) || (mode === 'ask' ? !question.trim() : question !== '') ||
      !textWithin(answer, 480) || !record(placements) ||
      !Object.entries(placements).every(([key, location]) => known(key, ALL_SLOT_IDS) && textWithin(location, 64))) return invalid();

  const responseIds = ['statement', ...(caseFile.witnesses.find((witness) => witness.id === id)?.responses ?? []).map((response) => response.id)];
  if (!known(choice, responseIds)) return invalid();
  return { op, mode, id, stance, cards: [...cards], slot, question, choice, placements: { ...placements } as BoardPlacements, answer };
}

function parseLocation(value: unknown, caseFile: CaseFile): SaveLocation | null {
  if (value === null) return null;
  if (!record(value) || !keysAllowed(value, ['route', 'witness', 'selectedCard', 'selectedCast', 'introStep']) ||
      typeof value.route !== 'string' || !isNavRoute(value.route) || !known(value.witness, witnessIds) ||
      !known(value.selectedCard, caseFile.cards.map((card) => card.id)) ||
      !known(value.selectedCast, CAST_ROSTER.map((cast) => cast.id)) ||
      !(value.introStep === null || value.introStep === 0 || value.introStep === 1 || value.introStep === 2)) return invalid();
  return {
    route: value.route, witness: value.witness, selectedCard: value.selectedCard,
    selectedCast: value.selectedCast, introStep: value.introStep,
  };
}

function checksum(bytes: Uint8Array): string {
  let hash = 0x811c9dc5;
  for (const byte of bytes) hash = Math.imul(hash ^ byte, 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** Compatibility only, not authentication: use actual authored case and compiled engine bytes. */
export async function caseRulesFingerprint(wasm: ArrayBuffer, caseFile: CaseFile): Promise<string> {
  const prefix = encoder.encode(JSON.stringify([CASE_ID, CASE_SAVE_VERSION, JOURNAL_POLICY_VERSION, caseFile]));
  const combined = new Uint8Array(prefix.length + wasm.byteLength);
  combined.set(prefix);
  combined.set(new Uint8Array(wasm), prefix.length);
  try {
    if (globalThis.crypto?.subtle) {
      const digest = await globalThis.crypto.subtle.digest('SHA-256', combined);
      return 'sha256-' + Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // Insecure/nonstandard browser contexts may not expose SubtleCrypto.
  }
  return 'fnv32-' + checksum(combined);
}

function encodeSave(payload: SavePayload): string {
  const serialized = JSON.stringify(payload);
  return `{"payload":${serialized},"checksum":"${checksum(encoder.encode(serialized))}"}`;
}

function decodeSave(raw: string, rules: string, caseFile: CaseFile): SavePayload {
  if (raw.length > MAX_CASE_SAVE_BYTES || encoder.encode(raw).byteLength > MAX_CASE_SAVE_BYTES) return invalid();
  const envelope: unknown = JSON.parse(raw);
  if (!record(envelope) || !keysAllowed(envelope, ['payload', 'checksum']) || !record(envelope.payload) ||
      envelope.checksum !== checksum(encoder.encode(JSON.stringify(envelope.payload)))) return invalid();
  const payload = envelope.payload;
  if (!keysAllowed(payload, ['version', 'caseId', 'rules', 'revision', 'commands', 'location']) ||
      payload.version !== CASE_SAVE_VERSION || payload.caseId !== CASE_ID || payload.rules !== rules) {
    throw new Error('Incompatible investigation save.');
  }
  if (typeof payload.revision !== 'number' || !Number.isSafeInteger(payload.revision) || payload.revision < 1 || payload.revision >= Number.MAX_SAFE_INTEGER ||
      !Array.isArray(payload.commands) || payload.commands.length > MAX_JOURNAL_ACTIONS) return invalid();

  const commands = payload.commands.map((command) => normalizeJournalCommand(command, caseFile));
  if (commands.slice(0, -1).some((command) => command.op === 'file')) return invalid();
  return {
    version: CASE_SAVE_VERSION, caseId: CASE_ID, rules, revision: payload.revision,
    commands, location: parseLocation(payload.location, caseFile),
  };
}

function sameLocation(a: SaveLocation | null, b: SaveLocation | null): boolean {
  return a === b || Boolean(a && b && a.route === b.route && a.witness === b.witness &&
    a.selectedCard === b.selectedCard && a.selectedCast === b.selectedCast && a.introStep === b.introStep);
}

export interface CaseJournal {
  readonly loaded: LoadedCase | null;
  status(): CaseSaveStatus;
  markRestored(): void;
  block(message: string): void;
  disable(message: string): void;
  append(command: JournalCommand, location: SaveLocation | null): void;
  saveLocation(location: SaveLocation): void;
  retrySave(): boolean;
  checkConflict(): void;
  clear(): boolean;
}

/** A local single-slot journal, with compare-before-write and readback to protect against stale tabs. */
export function openCaseJournal(options: {
  storage: CaseStorage | null;
  rules: string;
  caseFile: CaseFile;
  onStatus?: (status: CaseSaveStatus) => void;
}): CaseJournal {
  const { storage, rules, caseFile, onStatus } = options;
  let status = CHECKING_SAVE;
  let expectedRaw: string | null = null;
  let revision = 0;
  let commands: JournalCommand[] = [];
  let location: SaveLocation | null = null;
  let loaded: LoadedCase | null = null;
  let writable = Boolean(storage);
  let knownSlot = false;

  function report(next: CaseSaveStatus) {
    if (status.kind === next.kind && status.message === next.message && status.retryable === next.retryable) return;
    status = next;
    try { onStatus?.(next); } catch { /* A status observer cannot invalidate a recorded action. */ }
  }

  function unavailable() {
    report(writable && knownSlot
      ? { kind: 'unavailable', retryable: true, message: 'The local checkpoint could not be confirmed. Your current progress is still in this tab. Retry saving before leaving.' }
      : { kind: 'unavailable', message: 'Local autosave is unavailable. Your current progress may not be saved outside this tab.' });
  }

  function conflict() {
    writable = false;
    report({ kind: 'conflict', message: 'Another tab changed the saved case. This tab will not overwrite it. Reload the saved case to continue from that checkpoint.' });
  }

  function block(message: string) {
    writable = false;
    report({ kind: 'blocked', message });
  }

  if (!storage) unavailable();
  else {
    try {
      expectedRaw = storage.getItem(CASE_SAVE_KEY);
      knownSlot = true;
      if (expectedRaw === null) report({ kind: 'fresh', message: 'Progress will save locally.' });
      else {
        try {
          const payload = decodeSave(expectedRaw, rules, caseFile);
          revision = payload.revision;
          commands = payload.commands;
          location = payload.location;
          loaded = { commands, location };
        } catch {
          block('The saved case is incompatible or damaged. It has not been overwritten. Start a new investigation only if you want to replace it.');
        }
      }
    } catch {
      writable = false;
      unavailable();
    }
  }

  function slotUnchanged(): boolean {
    if (!storage || !knownSlot) return false;
    try {
      if (storage.getItem(CASE_SAVE_KEY) !== expectedRaw) {
        conflict();
        return false;
      }
      return true;
    } catch {
      unavailable();
      return false;
    }
  }

  function persist(): boolean {
    if (!writable || !storage || !slotUnchanged()) return false;
    const payload: SavePayload = {
      version: CASE_SAVE_VERSION, caseId: CASE_ID, rules, revision: revision + 1, commands, location,
    };
    const raw = encodeSave(payload);
    if (commands.length > MAX_JOURNAL_ACTIONS || encoder.encode(raw).length > MAX_CASE_SAVE_BYTES) {
      writable = false;
      report({ kind: 'unavailable', message: 'This case exceeds the local autosave limit. The last good checkpoint is preserved; new progress is in this tab only.' });
      return false;
    }
    try {
      storage.setItem(CASE_SAVE_KEY, raw);
      expectedRaw = raw;
      revision = payload.revision;
      if (storage.getItem(CASE_SAVE_KEY) !== raw) {
        conflict();
        return false;
      }
      report({ kind: 'saved', message: 'Saved locally' });
      return true;
    } catch {
      unavailable();
      return false;
    }
  }

  return {
    get loaded() { return loaded; },
    status: () => status,
    markRestored() {
      if (writable && status.kind !== 'unavailable') report({ kind: 'saved', message: 'Saved locally' });
    },
    block,
    disable(message) {
      writable = false;
      report({ kind: 'unavailable', message });
    },
    append(command, nextLocation) {
      if (!writable) return;
      commands = [...commands, command];
      // View location is optional convenience, never a precondition for saving an accepted action.
      try { if (nextLocation) location = parseLocation(nextLocation, caseFile); } catch { /* Keep the last valid location. */ }
      persist();
    },
    saveLocation(nextLocation) {
      if (!writable || sameLocation(location, nextLocation)) return;
      try { location = parseLocation(nextLocation, caseFile); } catch { return; }
      persist();
    },
    retrySave() {
      if (status.kind !== 'unavailable' || !status.retryable) return false;
      return persist();
    },
    checkConflict() {
      if (writable) slotUnchanged();
    },
    clear() {
      if (!storage) return true;
      if (!slotUnchanged()) return false;
      try {
        storage.removeItem(CASE_SAVE_KEY);
        expectedRaw = null;
        writable = false;
        if (storage.getItem(CASE_SAVE_KEY) !== null) {
          conflict();
          return false;
        }
        return true;
      } catch {
        unavailable();
        return false;
      }
    },
  };
}
