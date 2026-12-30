export type WitnessId = 'arthur' | 'june' | 'sato';

export type CastId =
  | WitnessId
  | 'mara'
  | 'tom'
  | 'clerk'
  | 'reporter'
  | 'edna'
  | 'daria'
  | 'runner';

export type NavRoute =
  | 'establishing'
  | 'leads'
  | 'evidence'
  | 'board'
  | 'witness'
  | 'compare'
  | 'timeline'
  | 'report'
  | 'cast';

export type AnchorId = Exclude<NavRoute, 'cast'>;

export type Stance = 'press' | 'reassure' | 'cite-policy';

export type InterviewMode = 'ask' | 'reconstruct' | 'confront' | 'question' | 'reply';

export type SlotRow = '1842' | '1844' | '1846';
export type SlotCol = 'arthur' | 'carton' | 'operator';
export type SlotId = `${SlotRow}-${SlotCol}`;

export type BoardPlacements = Partial<Record<SlotId, string>>;

export type CharacterMood = 'neutral' | 'polite' | 'guarded' | 'concession';

export type RenderMode = '3d' | 'static';

export type PanelLayout = 'open' | 'collapsed' | 'sheet_expanded';
export type ReadingLayout = Exclude<PanelLayout, 'collapsed'>;

export type EngineLifecycle = 'booting' | 'ready' | 'fatal_error';

export type ModelHealthState = 'checking' | 'online' | 'offline' | 'busy';

export type AsyncStatus =
  | 'idle'
  | 'searching'
  | 'reconstructing'
  | 'interviewing'
  | 'filing'
  | 'confirming';

export interface CaseCard {
  id: string;
  title: string;
  text: string;
  facts?: Record<string, string>;
  factNeeds?: Record<string, string[]>;
}

export interface CaseLead {
  id: string;
  label: string;
  cards: string[];
  needs: string[];
  any?: string[];
}

export interface CaseWitnessResponse {
  id: string;
  description: string;
  line: string;
  triggers?: string[];
  grants?: string[];
  needs?: string[];
  mustShow?: string[];
  unlessShown?: string[];
  modes?: InterviewMode[];
  offer?: boolean;
  signed?: boolean;
}

export interface CaseWitness {
  id: WitnessId;
  name: string;
  brief: string;
  responses: CaseWitnessResponse[];
}

export interface CaseFinding {
  id: string;
  text: string;
  proof: string;
  needs: string[];
  any?: string[];
}

export interface CaseFile {
  title: string;
  opening: string;
  initial: string[];
  cards: CaseCard[];
  leads: CaseLead[];
  witnesses: CaseWitness[];
  findings: CaseFinding[];
  slots: Record<SlotId, string[]>;
}

export interface RawStatementTurn {
  pass: number;
  option?: string;
  question?: string;
  answer?: string;
  line?: string;
  shown?: string[];
  board?: BoardPlacements;
}

export interface EngineState {
  evidence?: string[];
  leads?: string[];
  tips?: string[];
  second?: string[];
  signed?: string[];
  offered?: boolean;
  protected?: boolean;
  filed?: boolean;
  statements?: Partial<Record<WitnessId, RawStatementTurn[]>>;
  investigator_sketch?: BoardPlacements;
  error?: string;
}

export interface EngineContextOption {
  id: string;
  description: string;
}

export interface EngineContextEvidence {
  id: string;
  title: string;
  text: string;
}

export interface EngineInterviewContext {
  witness: string;
  witness_id?: WitnessId;
  brief: string;
  mode: InterviewMode;
  stance: Stance;
  existing: string[];
  board: BoardPlacements;
  slots: Partial<Record<SlotId, string[]>>;
  evidence: EngineContextEvidence[];
  challenge?: string;
  required_slot?: SlotId | '';
  question: string;
  recent_dialogue: string[];
  recent_turns?: Array<{ question: string; answer: string }>;
  options: EngineContextOption[];
  feedback?: string;
}

export interface EngineListItem {
  id: string;
  label: string;
}

export interface Report {
  filed?: boolean;
  headline?: string[];
  open?: string[];
  available?: string[];
  private_note?: string;
  error?: string;
}

export interface Lead {
  id: string;
  title: string;
}

export interface Card {
  id: string;
  title: string;
  text: string;
  facts: string[];
}

export interface ReferralPassCue {
  witnessId: WitnessId;
  turnIndex: number;
}

export interface LeadDiscovery {
  leadId: string;
  cards: Card[];
  referralPassCue?: ReferralPassCue;
}

export interface WitnessSummary {
  id: WitnessId;
  title: string;
  available: boolean;
  modes: InterviewMode[];
  pass: number;
  canRewind: boolean;
  signed: boolean;
}

export interface Testimony {
  witness: WitnessId;
  pass: number;
  option?: string;
  question?: string;
  answer?: string;
  line?: string;
  shown: string[];
  board: BoardPlacements;
}

export interface BoardPass {
  pass: number;
  board: BoardPlacements;
}

export interface TimelineItem {
  id: string;
  time: string;
  title: string;
  text: string;
  caveat: string;
}

export interface Finding {
  id: string;
  title: string;
  proof: string;
  available: boolean;
  blocked: boolean;
  status: string;
}

export interface CastMember {
  id: CastId;
  name: string;
  role: string;
  group: 'Witness' | 'Cast';
}

export interface Notebook {
  title: string;
  opening: string;
  leads: Lead[];
  cards: Card[];
  witnesses: WitnessSummary[];
  board: BoardPlacements;
  slotOptions: Record<SlotId, string[]>;
  passes: BoardPass[];
  transcript: Record<WitnessId, Testimony[]>;
  timeline: TimelineItem[];
  findings: Finding[];
  pass: number;
  canRewind: boolean;
  hasReconstruction: boolean;
  investigatorSketch?: BoardPlacements;
  offered: boolean;
  protected: boolean;
  signed: string[];
  tips: string[];
  filed: boolean;
  report: Report | null;
}

export interface InterviewCommand {
  mode: InterviewMode;
  id: WitnessId;
  stance: Stance;
  show: string[];
  question: string;
  slot: SlotId | '';
}

export interface TestimonyModelResult {
  option: string;
  placements: BoardPlacements;
  answer: string;
}

export interface PendingInterview {
  command: InterviewCommand;
  retried: boolean;
  status: 'running' | 'failed';
}

export interface ToastState {
  type: 'ok' | 'error' | 'info';
  text: string;
}

export interface HoverTooltipState {
  label: string;
  x: number;
  y: number;
}

export type ConfirmModalState =
  | { kind: 'rewind'; witnessId: WitnessId; title: string; message: string; okLabel: string }
  | { kind: 'accept'; title: string; message: string; okLabel: string }
  | { kind: 'decline'; title: string; message: string; okLabel: string }
  | { kind: 'file'; findings: string[]; title: string; message: string; okLabel: string }
  | { kind: 'new-case'; title: string; message: string; okLabel: string }
  | { kind: 'reload-case'; title: string; message: string; okLabel: string };

export interface CastAssetEntry {
  path: string;
  character: CastId;
  tier: 'desktop' | 'mobile';
}

export interface CastManifest {
  characterAssets: CastAssetEntry[];
  separateProp?: {
    path: string;
  };
}
