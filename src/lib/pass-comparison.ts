import type { Notebook, Testimony, WitnessId } from '@/types/game';
import { MAX_QUESTION_BYTES, questionByteLength } from '@/lib/constants';
import { isShareableExhibit } from '@/lib/evidence-access';

export interface VerbalRecord {
  testimony: Testimony;
  position: number;
  speech: string;
  recorded: string;
}

export interface MatchedVerbalRecord {
  first: VerbalRecord;
  second: VerbalRecord;
  changed: boolean;
  recordStatusChanged: boolean;
  exhibitsChanged: boolean;
}

export interface VerbalComparison {
  matched: MatchedVerbalRecord[];
  onlyFirst: VerbalRecord[];
  onlySecond: VerbalRecord[];
  firstCount: number;
  secondCount: number;
}

function questionKey(turn: Testimony): string | null {
  const question = turn.question?.normalize('NFKC').toLocaleLowerCase('en').trim().replace(/[.!?]+$/, '').replace(/\s+/g, ' ').trim();
  // Historical turns do not store the original mode. An option without an explicit question
  // cannot distinguish a question, confrontation or public response confidently.
  return question || null;
}

export function compareVerbalRecords(history: readonly Testimony[], witness: WitnessId): VerbalComparison {
  const records = history.flatMap((testimony, position): VerbalRecord[] => {
    if (testimony.witness !== witness || (testimony.pass !== 1 && testimony.pass !== 2)) return [];
    const recorded = testimony.line ?? '';
    const speech = testimony.answer && testimony.answer !== recorded ? testimony.answer : '';
    if (!testimony.question?.trim() && !speech && !recorded) return [];
    return [{ testimony, position, speech, recorded }];
  });
  const first = records.filter(record => record.testimony.pass === 1);
  const second = records.filter(record => record.testimony.pass === 2);
  const index = (entries: VerbalRecord[]) => {
    const groups = new Map<string, VerbalRecord[]>();
    for (const entry of entries) {
      const key = questionKey(entry.testimony);
      if (key === null) continue;
      const group = groups.get(key);
      if (group) group.push(entry);
      else groups.set(key, [entry]);
    }
    return groups;
  };
  const firstGroups = index(first);
  const secondGroups = index(second);
  const matched: MatchedVerbalRecord[] = [];
  const usedFirst = new Set<number>();
  const usedSecond = new Set<number>();
  for (const entry of first) {
    const key = questionKey(entry.testimony);
    if (key === null || firstGroups.get(key)?.length !== 1 || secondGroups.get(key)?.length !== 1) continue;
    const other = secondGroups.get(key)![0];
    const firstWording = [entry.speech, entry.recorded].filter(Boolean);
    const secondWording = [other.speech, other.recorded].filter(Boolean);
    matched.push({
      first: entry,
      second: other,
      changed: firstWording.length !== secondWording.length || firstWording.some((text, index) => text !== secondWording[index]),
      recordStatusChanged: Boolean(entry.speech) !== Boolean(other.speech) || Boolean(entry.recorded) !== Boolean(other.recorded),
      exhibitsChanged: JSON.stringify([...new Set(entry.testimony.shown)].sort()) !== JSON.stringify([...new Set(other.testimony.shown)].sort()),
    });
    usedFirst.add(entry.position);
    usedSecond.add(other.position);
  }
  return {
    matched,
    onlyFirst: first.filter(record => !usedFirst.has(record.position)),
    onlySecond: second.filter(record => !usedSecond.has(record.position)),
    firstCount: first.length,
    secondCount: second.length,
  };
}

export interface PassQuestionDraft {
  position: number;
  question: string;
}

export function repeatablePassQuestions(notebook: Notebook | null, witness: WitnessId): Map<number, PassQuestionDraft> {
  const drafts = new Map<number, PassQuestionDraft>();
  if (!notebook || notebook.filed || notebook.offered || (witness === 'june' && notebook.protected)) return drafts;
  const current = notebook.witnesses.find(item => item.id === witness);
  if (!current?.available || current.signed || current.pass !== 2 || !current.modes.includes('ask') || notebook.signed.includes(witness)) return drafts;
  const history = notebook.transcript[witness] ?? [];
  const firstCounts = new Map<string, number>();
  const secondKeys = new Set<string>();
  for (const turn of history) {
    if (turn.witness !== witness) continue;
    const key = questionKey(turn);
    if (!key) continue;
    if (turn.pass === 1) firstCounts.set(key, (firstCounts.get(key) ?? 0) + 1);
    else if (turn.pass === 2) secondKeys.add(key);
  }
  history.forEach((turn, position) => {
    const key = questionKey(turn);
    if (turn.witness !== witness || turn.pass !== 1 || !key || firstCounts.get(key) !== 1 || secondKeys.has(key) ||
        !turn.question?.trim() || questionByteLength(turn.question) > MAX_QUESTION_BYTES ||
        !(turn.answer?.trim() || turn.line?.trim()) ||
        turn.shown.some(id => id === 'correction' || !isShareableExhibit(notebook, id))) return;
    drafts.set(position, { position, question: turn.question });
  });
  return drafts;
}

export function differingParts(text: string, other: string): [string, string, string] {
  if (text === other) return [text, '', ''];
  const a = Array.from(text), b = Array.from(other);
  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < a.length - prefix && suffix < b.length - prefix && a[a.length - 1 - suffix] === b[b.length - 1 - suffix]) suffix++;
  return [a.slice(0, prefix).join(''), a.slice(prefix, a.length - suffix).join(''), a.slice(a.length - suffix).join('')];
}
