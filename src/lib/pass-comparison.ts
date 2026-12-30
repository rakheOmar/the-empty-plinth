import type { Testimony, WitnessId } from '@/types/game';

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
  exhibitsChanged: boolean;
}

export interface VerbalComparison {
  matched: MatchedVerbalRecord[];
  onlyFirst: VerbalRecord[];
  onlySecond: VerbalRecord[];
  firstCount: number;
  secondCount: number;
}

function comparisonKey(record: VerbalRecord): string | null {
  const turn = record.testimony;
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
      const key = comparisonKey(entry);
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
    const key = comparisonKey(entry);
    if (key === null || firstGroups.get(key)?.length !== 1 || secondGroups.get(key)?.length !== 1) continue;
    const other = secondGroups.get(key)![0];
    matched.push({
      first: entry,
      second: other,
      changed: entry.speech !== other.speech || entry.recorded !== other.recorded,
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

export function differingParts(text: string, other: string): [string, string, string] {
  if (text === other) return [text, '', ''];
  const a = Array.from(text), b = Array.from(other);
  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < a.length - prefix && suffix < b.length - prefix && a[a.length - 1 - suffix] === b[b.length - 1 - suffix]) suffix++;
  return [a.slice(0, prefix).join(''), a.slice(prefix, a.length - suffix).join(''), a.slice(a.length - suffix).join('')];
}
