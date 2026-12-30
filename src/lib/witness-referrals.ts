import rawCase from '@/data/empty-plinth.json';
import { getLeadDisplayTitle, LEAD_GATES, resolveLeadStatus } from '@/lib/lead-gates';
import type { CaseFile, Notebook, WitnessId } from '@/types/game';

export interface WitnessReferral {
  leadId: string;
  title: string;
  turnIndex: number;
}

export function getWitnessReferrals(notebook: Notebook | null, witnessId: WitnessId): WitnessReferral[] {
  if (!notebook || notebook.filed || !notebook.witnesses.some(witness => witness.id === witnessId && witness.available)) return [];
  const responses = (rawCase as unknown as CaseFile).witnesses.find(witness => witness.id === witnessId)?.responses ?? [];
  const grantedBy = new Map<string, number>();
  (notebook.transcript[witnessId] ?? []).forEach((turn, index) => {
    if (turn.witness !== witnessId) return;
    const grants = responses.find(response => response.id === turn.option)?.grants ?? [];
    for (const tip of grants) {
      if (notebook.tips.includes(tip)) grantedBy.set(tip, index);
    }
  });

  const byTip = new Map<string, WitnessReferral>();
  for (const lead of notebook.leads) {
    const status = resolveLeadStatus(lead.id, notebook);
    const tipId = LEAD_GATES[lead.id]?.bypassTip?.id ?? lead.id;
    const turnIndex = grantedBy.get(tipId);
    if (status.gate || !status.bypassLabel || turnIndex === undefined) continue;
    // A direct referral is a single shortcut even if the same tip also bypasses a documentary route.
    if (!byTip.has(tipId) || lead.id === tipId) {
      byTip.set(tipId, { leadId: lead.id, title: getLeadDisplayTitle(lead), turnIndex });
    }
  }
  return [...byTip.values()];
}
