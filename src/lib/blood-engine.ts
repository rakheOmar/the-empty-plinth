import rawCaseFile from '@/data/empty-plinth.json';
import wasmUrl from '../../engine/build/engine.wasm?url';
import { caseRulesFingerprint, normalizeJournalCommand, openCaseJournal, type CaseSaveStatus, type CaseStorage, type JournalCommand, type SaveLocation } from '@/lib/case-journal';
import { witnessCommit } from '@/lib/testimony-policy';
import { custodyReplyRecordIds } from '@/lib/evidence-access';
import type {
  BoardPass,
  BoardPlacements,
  CaseFile,
  EngineContextEvidence,
  EngineInterviewContext,
  EngineListItem,
  EngineState,
  Finding,
  InterviewMode,
  Notebook,
  Report,
  SlotId,
  Stance,
  Testimony,
  WitnessId,
} from '@/types/game';
import {
  ALL_SLOT_IDS,
  asArray,
  TIMELINE_HINTS,
} from '@/lib/constants';

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

export const caseFile = rawCaseFile as unknown as CaseFile;
const CUSTODY_RECORD_IDS = custodyReplyRecordIds(caseFile);

interface BloodExports {
  memory: WebAssembly.Memory;
  blood_alloc: (size: number, align: number) => number;
  blood_free: (ptr: number, size: number) => void;
  dispatch_json: (inPtr: number, inLen: number, outPtr: number, outCap: number) => number;
}

export type WasmDispatch = <T>(request: Record<string, unknown>, prefix?: string) => T;

export class BloodValidationError extends Error {
  readonly code?: string;

  constructor(message: string, code?: string) {
    super(message);
    this.name = 'BloodValidationError';
    this.code = code;
  }
}

type FiledReport = Report & { state_delta: { filed: true } };

export async function openBloodWasm(wasmBytes: ArrayBuffer): Promise<WasmDispatch> {
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const exports = instance.exports as unknown as BloodExports;
  const { memory, blood_alloc: allocate, blood_free: free, dispatch_json: dispatch } = exports;
  const initialOutputSize = 65536;
  const maxOutputSize = 1048576;

  return <T>(request: Record<string, unknown>, prefix = ''): T => {
    const input = encoder.encode(prefix + JSON.stringify(request));
    const inputPointer = allocate(input.length, 1) >>> 0;
    if (!inputPointer) throw new Error('Unable to allocate the engine input buffer.');
    try {
      new Uint8Array(memory.buffer, inputPointer, input.length).set(input);
      let capacity = initialOutputSize;
      for (let attempt = 0; attempt < 2; attempt++) {
        const outputSize = capacity;
        const outputPointer = allocate(outputSize, 1) >>> 0;
        if (!outputPointer) throw new Error('Unable to allocate the engine output buffer.');
        try {
          const size = dispatch(inputPointer, input.length, outputPointer, outputSize) >>> 0;
          if (!size) throw new Error('The engine did not return a valid response.');
          if (size > maxOutputSize) throw new Error('The engine response exceeds the 1 MiB limit.');
          if (size <= outputSize) {
            return JSON.parse(decoder.decode(new Uint8Array(memory.buffer, outputPointer, size))) as T;
          }
          capacity = size;
        } finally {
          free(outputPointer, outputSize);
        }
      }
      throw new Error('The engine did not return a stable response size.');
    } finally {
      free(inputPointer, input.length);
    }
  };
}

function witnessUnlocked(state: EngineState, id: WitnessId): boolean {
  if (id === 'june') {
    return asArray(state.evidence).includes('apprentice-key') || asArray(state.tips).includes('ask-june');
  }
  return true;
}

function activePass(state: EngineState, id: WitnessId): number {
  return asArray(state.second).includes(id) ? 2 : 1;
}

function latestBoard(state: EngineState, id: WitnessId, pass: number): BoardPlacements {
  const history = asArray(state.statements?.[id]);
  let board: BoardPlacements = {};
  for (const turn of history) {
    if (turn.pass === pass && turn.board && Object.keys(turn.board).length > 0) {
      board = turn.board;
    }
  }
  return board;
}

export interface BloodEngine {
  getState(): EngineState;
  getResumeInfo(): { restored: boolean; hadProgress: boolean; location: SaveLocation | null; filedReport: Report | null; status: CaseSaveStatus };
  saveLocation(location: SaveLocation): void;
  retrySave(): boolean;
  checkSaveConflict(): void;
  clearSavedCase(): boolean;
  getNotebook(activeWitness: WitnessId, lastReport: Report | null): Notebook;
  search(leadId: string): {
    nextState: EngineState;
    addedIds: string[];
    addedTitles: string[];
    firstAddedId: string | null;
  };
  inspect(cardId: string): unknown;
  rewind(witnessId: WitnessId): EngineState;
  accept(): EngineState;
  decline(): EngineState;
  preview(findings: string[]): Report;
  file(findings: string[]): { nextState: EngineState; report: Report };
  saveSketch(params: {
    placements: BoardPlacements;
    cards: string[];
  }): EngineState;
  buildContext(params: {
    mode: InterviewMode;
    id: WitnessId;
    cards: string[];
    stance: Stance;
    slot: SlotId | '';
    question: string;
  }): EngineInterviewContext;
  commit(command: Record<string, unknown>): EngineState;
}

export interface BloodEngineOptions {
  signal?: AbortSignal;
  persistence?: {
    storage: CaseStorage | null;
    readLocation: () => SaveLocation | null;
    onStatus: (status: CaseSaveStatus) => void;
  };
}

export async function createBloodEngine(options: BloodEngineOptions = {}): Promise<BloodEngine> {
  const { signal, persistence } = options;
  const checkCancelled = () => {
    if (signal?.aborted) throw new Error('Investigation loading cancelled.');
  };
  checkCancelled();
  const response = await fetch(wasmUrl, { signal });
  if (!response.ok) throw new Error(`Failed to fetch engine.wasm (HTTP ${response.status}).`);
  const bytes = await response.arrayBuffer();
  const run = await openBloodWasm(bytes);
  checkCancelled();
  const journal = persistence
    ? openCaseJournal({ storage: persistence.storage, rules: await caseRulesFingerprint(bytes, caseFile), caseFile, onStatus: persistence.onStatus })
    : null;
  checkCancelled();

  const initialRaw = run<EngineState>({ case_file: caseFile, command: { op: 'start' } }, 'investigation\n');
  if (initialRaw?.error) throw new Error(initialRaw.error);
  let state: EngineState = initialRaw;
  let filedReport: Report | null = null;
  let restored = false;
  let resumedLocation: SaveLocation | null = null;

  const exec = <T>(
    command: Record<string, unknown>,
    requestCase: object = caseFile,
    requestState: EngineState = state,
  ): T => {
    const res = run<T & { error?: string; code?: string }>({ case_file: requestCase, state: requestState, command }, 'investigation\n');
    if (res && typeof res === 'object' && 'error' in res && res.error) {
      throw new BloodValidationError(res.error, res.code);
    }
    return res;
  };

  // Only these read-only queries may omit the transcript; Blood still decides eligibility.
  const notebookQuery = <T>(op: 'leads' | 'cards' | 'preview'): T =>
    exec<T>({ op }, {
      title: '',
      opening: '',
      initial: [],
      cards: op === 'cards' ? caseFile.cards.map(({ id, title }) => ({ id, title, text: '' })) : [],
      leads: op === 'leads' ? caseFile.leads : [],
      witnesses: [],
      findings: op === 'preview' ? caseFile.findings : [],
      slots: {},
    }, {
      evidence: state.evidence,
      ...(op === 'leads' ? { tips: state.tips, leads: state.leads } : {}),
      ...(op === 'preview' ? { tips: state.tips, protected: state.protected } : {}),
    });

  let replyEligibility: { key: string; available: boolean } | undefined;
  const custodyReplyAvailable = (collected: ReadonlySet<string>): boolean => {
    if (state.filed || CUSTODY_RECORD_IDS.length === 0 || !CUSTODY_RECORD_IDS.every(id => collected.has(id))) return false;
    const pass = activePass(state, 'sato');
    const history = new Map<string, Set<string>>();
    for (const turn of asArray(state.statements?.sato)) {
      if (turn.pass !== pass) continue;
      const option = turn.option ?? '';
      const shown = history.get(option) ?? new Set<string>();
      for (const id of asArray(turn.shown)) shown.add(id);
      history.set(option, shown);
    }
    const eligibilityState: EngineState = {
      evidence: state.evidence, tips: state.tips, offered: state.offered, protected: state.protected,
      second: state.second, signed: state.signed,
      statements: { sato: [...history].map(([option, shown]) => ({ option, shown: [...shown], pass, line: '', board: {} })) },
    };
    const key = JSON.stringify(eligibilityState);
    if (replyEligibility?.key === key) return replyEligibility.available;
    let available: boolean;
    try {
      const context = exec<Partial<EngineInterviewContext>>({ op: 'context', id: 'sato', mode: 'reply', cards: CUSTODY_RECORD_IDS }, {
        title: '', opening: '', initial: [],
        cards: caseFile.cards.filter(card => CUSTODY_RECORD_IDS.includes(card.id)),
        witnesses: caseFile.witnesses.filter(witness => witness.id === 'sato'),
        leads: [], findings: [], slots: {},
      }, eligibilityState);
      available = asArray(context.options).length > 0;
    } catch (error) {
      if (!(error instanceof BloodValidationError) || !error.message.startsWith('No new testimony is available.')) throw error;
      available = false;
    }
    replyEligibility = { key, available };
    return available;
  };

  const getNotebook = (activeWitness: WitnessId, lastReport: Report | null): Notebook => {
    const ev = asArray(state.evidence);
    const collected = new Set(ev);
    const leads = asArray(notebookQuery<EngineListItem[]>('leads')).map((item) => ({
      id: item.id,
      title: item.label,
    }));

    const acquisitionOrder = new Map(ev.map((id, index) => [id, index]));
    const acquiredCards = asArray(notebookQuery<EngineListItem[]>('cards'));
    acquiredCards.sort((a, b) => (acquisitionOrder.get(a.id) ?? ev.length) - (acquisitionOrder.get(b.id) ?? ev.length));
    const cards = acquiredCards.map((item) => {
      const card = caseFile.cards.find((c) => c.id === item.id);
      return {
        id: item.id,
        title: item.label,
        text: card?.text ?? '',
        facts: Object.entries(card?.facts ?? {})
          .filter(([key]) => (card?.factNeeds?.[key] ?? []).every(id => collected.has(id)))
          .map(([key, value]) => `${key}: ${value}`),
      };
    });

    const arthurPass = activePass(state, 'arthur');
    const arthurPass1 = latestBoard(state, 'arthur', 1);
    const arthurPass2 = latestBoard(state, 'arthur', 2);
    const board = arthurPass === 2 ? arthurPass2 : arthurPass1;
    const passes: BoardPass[] = [];
    if (Object.keys(arthurPass1).length > 0) passes.push({ pass: 1, board: arthurPass1 });
    if (Object.keys(arthurPass2).length > 0) passes.push({ pass: 2, board: arthurPass2 });

    const witnesses = caseFile.witnesses.map((w) => {
      const unlocked = witnessUnlocked(state, w.id);
      const modes: InterviewMode[] =
        w.id === 'arthur'
          ? Object.keys(board).length > 0 ? ['ask', 'confront', 'question'] : ['ask', 'reconstruct', 'question']
          : w.id === 'sato'
            ? custodyReplyAvailable(collected)
              ? ['ask', 'question', 'reply']
              : ['ask', 'question']
            : ['ask', 'question'];
      const history = asArray(state.statements?.[w.id]);
      const pass = activePass(state, w.id);
      const canRewind =
        history.length > 0 &&
        !asArray(state.second).includes(w.id) &&
        !asArray(state.signed).includes(w.id);

      return {
        id: w.id,
        title: w.name,
        available: unlocked,
        modes,
        pass,
        canRewind,
        signed: asArray(state.signed).includes(w.id),
      };
    });

    const transcript: Record<WitnessId, Testimony[]> = {
      arthur: [],
      june: [],
      sato: [],
    };
    for (const w of caseFile.witnesses) {
      transcript[w.id] = asArray(state.statements?.[w.id]).map((t) => ({
        witness: w.id,
        pass: t.pass,
        option: t.option,
        question: t.question,
        answer: t.answer,
        line: t.line,
        shown: asArray(t.shown),
        board: t.board ?? {},
      }));
    }

    const timeline = caseFile.cards
      .filter((c) => ev.includes(c.id) && Boolean(TIMELINE_HINTS[c.id]))
      .map((c) => ({
        id: c.id,
        time: TIMELINE_HINTS[c.id].time,
        title: c.title,
        text: c.text,
        caveat: TIMELINE_HINTS[c.id].caveat,
      }));

    // Note: Blood omits `available` when empty on `preview`
    const preview = notebookQuery<Report>('preview') ?? {};
    const availableFindings = asArray(preview.available);
    const findings: Finding[] = caseFile.findings.map((f) => {
      const confidential = f.id === 'public-june' && Boolean(state.protected);
      const ready = availableFindings.includes(f.id);
      return {
        id: f.id,
        title: f.text,
        proof: f.proof,
        available: ready && !confidential,
        blocked: confidential,
        status: confidential ? 'Protected' : ready ? f.proof : 'Open',
      };
    });

    const slotOptions = {} as Record<SlotId, string[]>;
    for (const slotId of ALL_SLOT_IDS) {
      slotOptions[slotId] = caseFile.slots[slotId] ?? ['unknown'];
    }

    const activeInfo = witnesses.find((w) => w.id === activeWitness) ?? witnesses[0];
    return {
      title: caseFile.title,
      opening: caseFile.opening,
      leads,
      cards,
      witnesses,
      board,
      slotOptions,
      passes,
      transcript,
      timeline,
      findings,
      pass: arthurPass,
      canRewind: Boolean(activeInfo?.canRewind),
      hasReconstruction: Object.keys(board).length > 0,
      investigatorSketch: state.investigator_sketch ?? {},
      offered: Boolean(state.offered),
      protected: Boolean(state.protected),
      signed: asArray(state.signed),
      tips: asArray(state.tips),
      filed: Boolean(state.filed),
      // A filed report is historical; an unfiled report must reflect current evidence and promises.
      report: lastReport?.filed === true ? lastReport : preview,
    };
  };

  const buildContext: BloodEngine['buildContext'] = ({ mode, id, cards, stance, slot, question }) => {
    const raw = exec<Partial<EngineInterviewContext>>({
      op: 'context',
      mode,
      id,
      cards,
      stance,
      slot,
      question,
    });
    return {
      witness: raw.witness ?? id,
      witness_id: id,
      brief: raw.brief ?? '',
      mode,
      stance,
      existing: asArray(raw.existing),
      board: raw.board ?? {},
      slots: raw.slots ?? {},
      evidence: asArray<EngineContextEvidence>(raw.evidence),
      challenge: raw.challenge,
      required_slot: raw.required_slot,
      question: raw.question ?? question,
      recent_dialogue: asArray(raw.recent_dialogue),
      recent_turns: asArray(raw.recent_turns),
      options: asArray(raw.options),
      feedback: raw.feedback,
    };
  };

  function checkpoint(command: Record<string, unknown>) {
    if (!journal || !persistence) return;
    try {
      let accepted = normalizeJournalCommand(command, caseFile);
      // Formal dialogue is reconstructed from the canonical authored Blood line, not stored as raw model prose.
      if (accepted.op === 'commit' && accepted.mode === 'ask' && accepted.choice !== 'statement') {
        const turn = state.statements?.[accepted.id]?.at(-1);
        if (turn?.line && turn.answer === turn.line) accepted = { ...accepted, answer: '' };
      }
      let location: SaveLocation | null = null;
      try { location = persistence.readLocation(); } catch { /* Save the committed action without optional view metadata. */ }
      journal.append(accepted, location);
    } catch {
      journal.disable('A recorded action could not be saved locally. The last good checkpoint is preserved; new progress is in this tab only.');
    }
  }

  function applyMutation(command: Record<string, unknown>, checkpointAccepted = true): { nextState: EngineState; report?: Report } {
    if (command.op === 'commit' && !state.filed && state.protected && Array.isArray(command.cards) && command.cards.includes('correction')) {
      throw new BloodValidationError('The confidential correction must remain in the private record.', 'private-exhibit');
    }
    if (command.op === 'file') {
      const { state_delta, ...report } = exec<FiledReport>(command);
      if (state_delta?.filed !== true || report.filed !== true) {
        throw new Error('Blood did not return a valid filing transition.');
      }
      state = { ...state, filed: state_delta.filed };
      filedReport = report;
      if (checkpointAccepted) checkpoint(command);
      return { nextState: state, report };
    }
    state = exec<EngineState>(command);
    if (checkpointAccepted) checkpoint(command);
    return { nextState: state };
  }

  function verifyReplay(command: JournalCommand) {
    if (command.op !== 'commit') return;
    if (command.cards.some((id) => !asArray(state.evidence).includes(id) || state.protected && id === 'correction')) {
      throw new Error('Unavailable or confidential exhibit in save.');
    }
    if (command.mode !== 'ask' && command.answer) throw new Error('Unexpected dialogue in saved action.');
    const context = buildContext({
      mode: command.mode, id: command.id, cards: command.cards, stance: command.stance,
      slot: command.slot, question: command.question,
    });
    const verified = witnessCommit({
      mode: command.mode, id: command.id, show: command.cards, stance: command.stance,
      slot: command.slot, question: command.question,
    }, context, { option: command.choice, answer: command.answer, placements: command.placements });
    if (verified.answer !== command.answer || JSON.stringify(verified.placements) !== JSON.stringify(command.placements)) {
      throw new Error('Saved witness dialogue failed validation.');
    }
  }

  if (journal?.loaded) {
    try {
      const saved = journal.loaded;
      for (let index = 0; index < saved.commands.length; index++) {
        checkCancelled();
        const command = saved.commands[index];
        verifyReplay(command);
        applyMutation(command, false);
        // Keep restoration responsive and abortable on long cases, rather than blocking one event-loop turn.
        if ((index + 1) % 8 === 0) await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
      checkCancelled();
      restored = true;
      resumedLocation = saved.location;
      journal.checkConflict();
      journal.markRestored();
    } catch {
      checkCancelled();
      state = initialRaw;
      filedReport = null;
      journal.block('The saved investigation did not pass the current rules. It has not been overwritten. Start a new investigation only to replace it.');
    }
  }

  return {
    getState: () => state,
    getNotebook,
    getResumeInfo: () => ({
      restored, hadProgress: restored && Boolean(journal?.loaded?.commands.length), location: resumedLocation, filedReport,
      status: journal?.status() ?? { kind: 'unavailable', message: 'Local autosave unavailable' },
    }),
    saveLocation: (location) => journal?.saveLocation(location),
    retrySave: () => journal?.retrySave() ?? false,
    checkSaveConflict: () => journal?.checkConflict(),
    clearSavedCase: () => journal?.clear() ?? true,
    search(leadId) {
      const before = new Set(asArray(state.evidence));
      applyMutation({ op: 'search', id: leadId });
      const afterIds = asArray(state.evidence).filter((id) => !before.has(id));
      const addedTitles = afterIds.map((id) => caseFile.cards.find((c) => c.id === id)?.title ?? id);
      return {
        nextState: state,
        addedIds: afterIds,
        addedTitles,
        firstAddedId: afterIds[0] ?? null,
      };
    },
    inspect(cardId) {
      return exec({ op: 'inspect', id: cardId });
    },
    rewind(witnessId) {
      return applyMutation({ op: 'rewind', id: witnessId }).nextState;
    },
    accept() {
      return applyMutation({ op: 'accept' }).nextState;
    },
    decline() {
      return applyMutation({ op: 'decline' }).nextState;
    },
    preview(findings) {
      return exec<Report>({ op: 'preview', findings });
    },
    file(findings) {
      const result = applyMutation({ op: 'file', findings });
      return { nextState: result.nextState, report: result.report! };
    },
    saveSketch({ placements, cards }) {
      return applyMutation({ op: 'sketch', cards, placements }).nextState;
    },
    buildContext,
    commit(command) {
      return applyMutation(command).nextState;
    },
  };
}
