import rawCase from '@/data/empty-plinth.json';
import { isShareableExhibit } from '@/lib/evidence-access';
import type { Card, CaseFile, Notebook, Report } from '@/types/game';

const caseFile = rawCase as unknown as CaseFile;

export function reportProofExhibits(notebook: Notebook | null, report: Report, findingId: string): Card[] {
  if (!notebook || !report.headline?.some(line => line.startsWith(`${findingId} [`))) return [];
  if (findingId === 'public-june' && (notebook.protected || report.private_note)) return [];
  const authored = caseFile.findings.find(finding => finding.id === findingId);
  const visible = notebook.findings.find(finding => finding.id === findingId);
  if (!authored || !visible?.available || visible.blocked) return [];
  const shareable = (id: string) => isShareableExhibit(notebook, id) && !(report.private_note && id === 'correction');
  if (!authored.needs.every(shareable)) return [];
  const alternatives = (authored.any ?? []).filter(shareable);
  if (authored.any?.length && !alternatives.length) return [];
  const cards = new Map(notebook.cards.map(card => [card.id, card]));
  return [...new Set([...authored.needs, ...alternatives])].flatMap(id => {
    const card = cards.get(id);
    return card ? [card] : [];
  });
}
