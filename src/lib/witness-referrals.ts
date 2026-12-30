import rawCase from '@/data/empty-plinth.json';
import { getLeadDisplayTitle, LEAD_GATES, resolveLeadStatus } from '@/lib/lead-gates';
import { isShareableExhibit } from '@/lib/evidence-access';
import type { CaseFile, LeadDiscovery, Notebook, ReferralPassCue, WitnessId } from '@/types/game';

export interface WitnessReferral {
  leadId: string;
  title: string;
  turnIndex: number;
}

function referralTipId(leadId: string): string {
  return LEAD_GATES[leadId]?.bypassTip?.id ?? leadId;
}

function grantedReferralTurns(notebook: Notebook, witnessId: WitnessId): Map<string, number> {
  const responses = (rawCase as unknown as CaseFile).witnesses.find(witness => witness.id === witnessId)?.responses ?? [];
  const grantedBy = new Map<string, number>();
  (notebook.transcript[witnessId] ?? []).forEach((turn, index) => {
    if (turn.witness !== witnessId) return;
    const grants = responses.find(response => response.id === turn.option)?.grants ?? [];
    for (const tip of grants) {
      if (notebook.tips.includes(tip)) grantedBy.set(tip, index);
    }
  });

  return grantedBy;
}

export function getWitnessReferrals(notebook: Notebook | null, witnessId: WitnessId): WitnessReferral[] {
  if (!notebook || notebook.filed || !notebook.witnesses.some(witness => witness.id === witnessId && witness.available)) return [];
  const grantedBy = grantedReferralTurns(notebook, witnessId);
  const byTip = new Map<string, WitnessReferral>();
  for (const lead of notebook.leads) {
    const status = resolveLeadStatus(lead.id, notebook);
    const tipId = referralTipId(lead.id);
    const turnIndex = grantedBy.get(tipId);
    if (status.gate || !status.bypassLabel || turnIndex === undefined) continue;
    // A direct referral is a single shortcut even if the same tip also bypasses a documentary route.
    if (!byTip.has(tipId) || lead.id === tipId) {
      byTip.set(tipId, { leadId: lead.id, title: getLeadDisplayTitle(lead), turnIndex });
    }
  }
  return [...byTip.values()];
}

function eligibleReferralPassCue(notebook: Notebook | null, discovery: LeadDiscovery | null): ReferralPassCue | null {
  if (!notebook || notebook.filed || notebook.offered || !discovery?.cards.length) return null;
  const lead = (rawCase as unknown as CaseFile).leads.find(entry => entry.id === discovery.leadId);
  if (!lead || notebook.leads.some(entry => entry.id === discovery.leadId)) return null;
  const cardIds = discovery.cards.map(card => card.id);
  if (new Set(cardIds).size !== cardIds.length || cardIds.some(id => !lead.cards.includes(id) || id === 'correction' || !isShareableExhibit(notebook, id))) return null;
  const status = resolveLeadStatus(lead.id, notebook);
  if (status.gate || !status.bypassLabel) return null;
  const tipId = referralTipId(lead.id);
  const cues: ReferralPassCue[] = [];
  for (const witness of notebook.witnesses) {
    if (!witness.available || !witness.canRewind || witness.pass !== 1 || witness.signed || (witness.id === 'june' && notebook.protected)) continue;
    const turnIndex = grantedReferralTurns(notebook, witness.id).get(tipId);
    if (turnIndex === undefined) continue;
    const history = notebook.transcript[witness.id] ?? [];
    const turn = history[turnIndex];
    if (!turn || turn.pass !== 1 || !turn.question?.trim() || !(turn.answer?.trim() || turn.line?.trim())) continue;
    const shown = new Set(history.filter(entry => entry.pass === 1).flatMap(entry => entry.shown));
    if (!cardIds.some(id => !shown.has(id))) continue;
    cues.push({ witnessId: witness.id, turnIndex });
  }
  return cues.length === 1 ? cues[0] : null;
}

export function captureReferralPassCue(before: Notebook | null, after: Notebook, discovery: LeadDiscovery): ReferralPassCue | null {
  if (!before || discovery.cards.some(card => before.cards.some(held => held.id === card.id))) return null;
  const cue = eligibleReferralPassCue(after, discovery);
  if (!cue || !getWitnessReferrals(before, cue.witnessId).some(referral => referral.leadId === discovery.leadId && referral.turnIndex === cue.turnIndex)) return null;
  return cue;
}

export function getReferralPassCue(notebook: Notebook | null, discovery: LeadDiscovery | null): ReferralPassCue | null {
  const captured = discovery?.referralPassCue;
  if (!captured) return null;
  const cue = eligibleReferralPassCue(notebook, discovery);
  return cue && cue.witnessId === captured.witnessId && cue.turnIndex === captured.turnIndex ? cue : null;
}
