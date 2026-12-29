import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { caseFile, openBloodWasm } from '@/lib/blood-engine';
import { getLeadDisplayTitle, resolveLeadStatus } from '@/lib/lead-gates';
import type { EngineListItem, EngineState, Notebook } from '@/types/game';
import { sampleNotebook } from './notebook-fixture';

const notebook = (state: EngineState): Notebook => ({
  ...sampleNotebook(), tips: state.tips ?? [], cards: caseFile.cards.filter(card => state.evidence?.includes(card.id)).map(card => ({ ...card, facts: [] })),
});

describe('clerk lead language', () => {
  it('describes all legitimate referral routes and shows a clear witness-led bypass without documentary prerequisites', async () => {
    const bytes = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
    const dispatch = await openBloodWasm(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    const send = <T>(state: EngineState | undefined, command: Record<string, unknown>) =>
      dispatch<T>({ case_file: caseFile, state, command }, 'investigation\n');
    const initial = send<EngineState>(undefined, { op: 'start' });
    const referred = send<EngineState>(initial, { op:'commit',mode:'ask',id:'sato',cards:['program'],stance:'cite-policy',choice:'custody-referral',question:'Who keeps the official custody papers for this opening?',answer:'The clerk has the official copy.' });
    expect(referred.error).toBeUndefined();
    expect(referred.evidence).not.toContain('transfer');
    expect(referred.evidence).not.toContain('bulletin');
    const item = send<EngineListItem[]>(referred,{op:'leads'}).find(lead=>lead.id==='clerk');
    expect(item?.label).toBe('Request the single-item custody copy using the work order, disputed bulletin or witness referral.');
    expect(getLeadDisplayTitle({ id:'clerk',title:item!.label})).toBe('Request the clerk’s single-item custody copy.');
    expect(resolveLeadStatus('clerk',notebook(referred))).toEqual({ gate:null,bypassLabel:'Tip from Sato' });
    expect(send<EngineState>(referred,{op:'search',id:'clerk'}).evidence).toContain('handoff');
    for(const [lead,card] of [['maintenance','transfer'],['press','bulletin']]) {
      const documentary=send<EngineState>(initial,{op:'search',id:lead});
      const status=resolveLeadStatus('clerk',notebook(documentary));
      expect(status.gate?.validate(card,notebook(documentary))).toBe(true);
      expect(status.bypassLabel).toBeNull();
    }
  });
});
