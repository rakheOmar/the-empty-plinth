import rawCaseFile from '@/data/empty-plinth.json';
import wasmUrl from '../../engine/build/engine.wasm?url';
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

interface BloodExports {
  memory: WebAssembly.Memory;
  blood_alloc: (size: number, align: number) => number;
  blood_free: (ptr: number, size: number) => void;
  dispatch_json: (inPtr: number, inLen: number, outPtr: number, outCap: number) => number;
}

export type WasmDispatch = <T>(request: Record<string, unknown>, prefix?: string) => T;

export async function openBloodWasm(wasmBytes: ArrayBuffer): Promise<WasmDispatch> {
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const exports = instance.exports as unknown as BloodExports;
  const { memory, blood_alloc: allocate, blood_free: free, dispatch_json: dispatch } = exports;
  const outputSize = 65536;

  return <T>(request: Record<string, unknown>, prefix = ''): T => {
    const input = encoder.encode(prefix + JSON.stringify(request));
    const inputPointer = allocate(input.length, 1) >>> 0;
    if (!inputPointer) throw new Error('Unable to allocate the engine input buffer.');
    try {
      const outputPointer = allocate(outputSize, 1) >>> 0;
      if (!outputPointer) throw new Error('Unable to allocate the engine output buffer.');
      try {
        new Uint8Array(memory.buffer, inputPointer, input.length).set(input);
        const size = dispatch(inputPointer, input.length, outputPointer, outputSize);
        if (!size || size > outputSize) throw new Error('The engine did not return a valid response.');
        return JSON.parse(decoder.decode(new Uint8Array(memory.buffer, outputPointer, size))) as T;
      } finally {
        free(outputPointer, outputSize);
      }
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
  reconstruct(params: {
    id: WitnessId;
    placements: BoardPlacements;
    cards: string[];
    stance: Stance;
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

export async function createBloodEngine(): Promise<BloodEngine> {
  const response = await fetch(wasmUrl);
  if (!response.ok) throw new Error(`Failed to fetch engine.wasm (HTTP ${response.status}).`);
  const bytes = await response.arrayBuffer();
  const run = await openBloodWasm(bytes);

  const initialRaw = run<EngineState>({ case_file: caseFile, command: { op: 'start' } }, 'investigation\n');
  if (initialRaw?.error) throw new Error(initialRaw.error);
  let state: EngineState = initialRaw;

  const exec = <T>(command: Record<string, unknown>): T => {
    const res = run<T & { error?: string }>({ case_file: caseFile, state, command }, 'investigation\n');
    if (res && typeof res === 'object' && 'error' in res && res.error) {
      throw new Error(res.error);
    }
    return res;
  };

  const getNotebook = (activeWitness: WitnessId, lastReport: Report | null): Notebook => {
    const leads = asArray(exec<EngineListItem[]>({ op: 'leads' })).map((item) => ({
      id: item.id,
      title: item.label,
    }));

    const cards = asArray(exec<EngineListItem[]>({ op: 'cards' })).map((item) => {
      const card = caseFile.cards.find((c) => c.id === item.id);
      return {
        id: item.id,
        title: item.label,
        text: card?.text ?? '',
        facts: Object.entries(card?.facts ?? {}).map(([k, v]) => `${k}: ${v}`),
      };
    });

    const arthurPass = activePass(state, 'arthur');
    const board = latestBoard(state, 'arthur', arthurPass);
    const arthurPass1 = latestBoard(state, 'arthur', 1);
    const arthurPass2 = latestBoard(state, 'arthur', 2);
    const passes: BoardPass[] = [];
    if (Object.keys(arthurPass1).length > 0) passes.push({ pass: 1, board: arthurPass1 });
    if (Object.keys(arthurPass2).length > 0) passes.push({ pass: 2, board: arthurPass2 });

    const ev = asArray(state.evidence);
    const witnesses = caseFile.witnesses.map((w) => {
      const unlocked = witnessUnlocked(state, w.id);
      const modes: InterviewMode[] =
        w.id === 'arthur'
          ? ['ask', 'reconstruct', 'confront', 'question']
          : w.id === 'sato'
            ? ev.includes('handoff') && ev.includes('bulletin')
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
    const preview = exec<Report>({ op: 'preview' }) ?? {};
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
      offered: Boolean(state.offered),
      protected: Boolean(state.protected),
      signed: asArray(state.signed),
      tips: asArray(state.tips),
      filed: Boolean(state.filed),
      report: lastReport ?? preview,
    };
  };

  return {
    getState: () => state,
    getNotebook,
    search(leadId) {
      const before = new Set(asArray(state.evidence));
      state = exec<EngineState>({ op: 'search', id: leadId });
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
      state = exec<EngineState>({ op: 'rewind', id: witnessId });
      return state;
    },
    accept() {
      state = exec<EngineState>({ op: 'accept' });
      return state;
    },
    decline() {
      state = exec<EngineState>({ op: 'decline' });
      return state;
    },
    preview(findings) {
      return exec<Report>({ op: 'preview', findings });
    },
    file(findings) {
      const report = exec<Report>({ op: 'file', findings });
      state = { ...state, filed: true };
      return { nextState: state, report };
    },
    reconstruct({ id, placements, cards, stance }) {
      state = exec<EngineState>({
        op: 'commit',
        mode: 'reconstruct',
        id,
        choice: 'statement',
        cards,
        stance,
        placements,
      });
      return state;
    },
    buildContext({ mode, id, cards, stance, slot, question }) {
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
        options: asArray(raw.options),
        feedback: raw.feedback,
      };
    },
    commit(command) {
      state = exec<EngineState>(command);
      return state;
    },
  };
}
