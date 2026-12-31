import { FIRST_LEAD_ID, STARTER_QUESTIONS } from '@/lib/constants';
import { custodyReplyRecordIds, isShareableExhibit } from '@/lib/evidence-access';
import rawCase from '@/data/empty-plinth.json';
import type { Card, CaseFile, Notebook, WitnessId } from '@/types/game';

export interface InterviewSuggestion {
  question: string;
  cards: readonly string[];
}

const RECORD_QUESTIONS: Readonly<Record<WitnessId, readonly InterviewSuggestion[]>> = {
  arthur: [
    {
      question: 'These camera records cover the same interval. How does your account fit them?',
      cards: ['panel', 'alley'],
    },
    {
      question: 'What was the coffee urn being brought in for?',
      cards: ['urn'],
    },
    {
      question: 'What can you tell me about the carton in the exterior footage?',
      cards: ['alley'],
    },
    {
      question: 'How do the west door entries fit your signed duty sheet?',
      cards: ['door', 'duty'],
    },
    {
      question: 'How was the override operated during your shift?',
      cards: ['panel'],
    },
    {
      question: 'Can you account for the badge entries at 18:42 and 18:46?',
      cards: ['door'],
    },
    {
      question: 'Your duty sheet says you stayed at the desk. Is that account complete?',
      cards: ['duty'],
    },
  ],
  june: [
    {
      question: 'How do you account for the two camera records from the corridor and west door?',
      cards: ['panel', 'alley'],
    },
    {
      question: 'How does the setup runner’s account fit the panel record?',
      cards: ['runner', 'panel'],
    },
    {
      question: 'What was the locker key used for between 18:34 and 19:01?',
      cards: ['apprentice-key'],
    },
    {
      question: 'What can you tell me about the apprentice cuff shown in the panel record?',
      cards: ['panel'],
    },
    {
      question: 'What was your daytime setup assignment on this duty sheet?',
      cards: ['duty'],
    },
  ],
  sato: [
    {
      question: 'What explains the difference between the custody acknowledgment and the bulletin?',
      cards: ['handoff', 'bulletin'],
    },
    {
      question: 'What is the relationship between the sponsorship letter and the archive objection?',
      cards: ['donor-letter', 'reyes-draft'],
    },
    {
      question: 'What did the objection to the recorded running order mean for the ceremony?',
      cards: ['reyes-draft', 'program'],
    },
    {
      question: 'What supported the bulletin sent at 08:16?',
      cards: ['bulletin'],
    },
    {
      question: 'What did the 07:42 custody acknowledgment record?',
      cards: ['handoff'],
    },
    {
      question: 'What did you learn about the maintenance transfer?',
      cards: ['transfer'],
    },
  ],
};

const CUSTODY_REFERRAL_QUESTION: InterviewSuggestion = {
  question: 'Who keeps the official custody papers for this opening?',
  cards: ['program'],
};

const CUSTODY_RECORD_IDS = custodyReplyRecordIds(rawCase as unknown as CaseFile);

export interface CustodyReplyGuidance {
  proposition: string;
  records: Card[];
  attached: string[];
  missing: string[];
  extras: string[];
  ready: boolean;
}

export function getCustodyReplyGuidance(
  notebook: Notebook | null, witness: WitnessId, pinned: readonly string[],
): CustodyReplyGuidance | null {
  if (!notebook || notebook.filed || witness !== 'sato' || CUSTODY_RECORD_IDS.length === 0) return null;
  const summary = notebook.witnesses.find(entry => entry.id === witness);
  if (!summary?.available || !summary.modes.includes('reply') ||
      !CUSTODY_RECORD_IDS.every(id => isShareableExhibit(notebook, id))) return null;

  const records = CUSTODY_RECORD_IDS.map(id => notebook.cards.find(card => card.id === id)!);
  const attached = CUSTODY_RECORD_IDS.filter(id => pinned.includes(id));
  const missing = CUSTODY_RECORD_IDS.filter(id => !pinned.includes(id));
  const extras = [...new Set(pinned.filter(id => !records.some(card => card.id === id)))];
  return {
    proposition: "You signed for the crate before telling the press it disappeared during Arthur's shift.",
    records, attached, missing, extras,
    ready: missing.length === 0 && extras.length === 0,
  };
}

export function isCustodyReplyReady(notebook: Notebook | null, witness: WitnessId, pinned: readonly string[]): boolean {
  return getCustodyReplyGuidance(notebook, witness, pinned)?.ready === true;
}

function questionKey(question: string): string {
  return question.trim().toLocaleLowerCase('en').replace(/[.!?]+$/, '').replace(/\s+/g, ' ');
}

/** Offer only questions the investigator can ask from the public case or records actually collected. */
export function getInterviewSuggestions(notebook: Notebook | null, witness: WitnessId): InterviewSuggestion[] {
  if (!notebook || notebook.filed) return [];
  const summary = notebook.witnesses.find((entry) => entry.id === witness);
  if (!summary?.available || !summary.modes.includes('ask')) return [];
  if (witness === 'june' && (notebook.offered || notebook.protected)) return [];
  const history = notebook.transcript[witness] ?? [];
  const signedCustody = witness === 'sato' && summary.signed &&
    (history.some(turn => turn.option === 'sign-custody') || notebook.tips.includes('sato-admission'));
  if (summary.signed && !signedCustody) return [];

  const turns = history.filter((turn) => signedCustody || turn.pass === summary.pass);
  const asked = new Set(turns.flatMap((turn) => turn.question ? [questionKey(turn.question)] : []));
  const unasked = (suggestion: InterviewSuggestion) => suggestion === CUSTODY_REFERRAL_QUESTION
    ? !turns.some(turn => turn.question && questionKey(turn.question) === questionKey(suggestion.question) && turn.shown.includes('program'))
    : !asked.has(questionKey(suggestion.question));
  const referralOpen = witness === 'sato' && !signedCustody &&
    !notebook.tips.includes('ask-clerk') &&
    !notebook.cards.some(({ id }) => id === 'handoff' || id === 'transfer' || id === 'bulletin');
  const records = referralOpen
    ? [...RECORD_QUESTIONS[witness], CUSTODY_REFERRAL_QUESTION]
    : RECORD_QUESTIONS[witness];
  const relevant = records.filter((suggestion) =>
    (!signedCustody || suggestion.cards.includes('reyes-draft')) &&
    suggestion.cards.every((id) => isShareableExhibit(notebook, id)) && unasked(suggestion),
  );

  if (signedCustody || turns.length > 0) return relevant.slice(0, 2);
  const neutral = STARTER_QUESTIONS[witness].map((question) => ({ question, cards: [] }));
  return [...relevant, ...neutral].filter(unasked).slice(0, 3);
}

export function shouldGuideFirstSearch(notebook: Notebook | null): boolean {
  return Boolean(notebook && !notebook.filed &&
    notebook.leads.some((lead) => lead.id === FIRST_LEAD_ID) &&
    notebook.cards.every((card) => rawCase.initial.includes(card.id)));
}

/** A reminder of the next investigative verb, not a clue or a preselected answer. */
export function getDeskGuidance(notebook: Notebook | null): string | null {
  if (!notebook || notebook.filed) return null;
  if (notebook.findings.some((finding) => finding.available && !finding.blocked)) {
    return notebook.leads.length > 0
      ? 'A verified finding is ready to file. You can also follow the remaining leads.'
      : 'A verified finding is ready to file. Review what the records support before publishing.';
  }
  if (notebook.leads.length === 0) {
    return 'Review your exhibits and testimony. File only what the records support.';
  }

  const hasTestimony = Object.values(notebook.transcript).some((turns) => turns.length > 0);
  if (hasTestimony) return 'Follow a testable detail from a witness’s account, and check it against an exhibit.';

  const hasNewExhibit = notebook.cards.some((card) => !rawCase.initial.includes(card.id));
  if (hasNewExhibit) return 'Read a collected exhibit, then take it to a witness or use it to follow a lead.';

  return 'Choose a lead to examine or ask a witness for their account. Check what you hear against the records.';
}
