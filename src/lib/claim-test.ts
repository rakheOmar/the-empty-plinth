import type { Card, Notebook } from '@/types/game';
import { comparisonPair } from '@/lib/evidence-comparison';
import { isShareableExhibit } from '@/lib/evidence-access';

export type ClaimRelation = 'conflicts' | 'unsettled';

export interface ClaimTestPair {
  source: Card & { id: 'duty' | 'bulletin' };
  comparison: Card;
}

export interface ClaimReading {
  relation: ClaimRelation;
  text: string;
}

function isClaimSource(card: Card): card is ClaimTestPair['source'] {
  return card.id === 'duty' || card.id === 'bulletin';
}

export function getClaimTestPair(notebook: Notebook | null, firstId: string, secondId: string): ClaimTestPair | null {
  if (!notebook || notebook.filed) return null;
  const pair = comparisonPair(notebook, firstId, secondId);
  if (!pair || pair.some(card => card.id === 'correction' || !isShareableExhibit(notebook, card.id))) return null;
  const [first, second] = pair;
  if (isClaimSource(first) && isClaimSource(second)) return null;
  if (isClaimSource(first)) return { source: first, comparison: second };
  if (isClaimSource(second)) return { source: second, comparison: first };
  return null;
}

const DOCUMENTARY_READINGS: Readonly<Record<ClaimTestPair['source']['id'], Readonly<Record<string, ClaimReading>>>> = {
  duty: {
    door: {
      relation: 'unsettled',
      text: 'The log records Badge #04 going out at 18:42 and coming back in at 18:46, but does not identify its bearer. It does not establish whether Arthur left the desk.',
    },
    alley: {
      relation: 'conflicts',
      text: 'The exterior footage identifies Arthur outside at 18:42 and beside the van at 18:44:30, conflicting with his signed claim that he stayed at the desk. It does not establish what happened to the capsule.',
    },
    panel: {
      relation: 'unsettled',
      text: 'The inspection shows a hand with an apprentice cuff, not a face. It does not establish Arthur’s location or identify the operator.',
    },
    urn: {
      relation: 'unsettled',
      text: 'The matching receipt and carton inspection establish the contents were a coffee urn. They do not establish Arthur’s location during the shift.',
    },
  },
  bulletin: {
    transfer: {
      relation: 'conflicts',
      text: 'The maintenance carbon records a 17:40 transfer before Arthur’s shift, in tension with the bulletin’s assertion that the capsule vanished on his shift. The carbon does not rule out a later movement, physically verify the capsule’s present location, or establish what Sato knew.',
    },
    handoff: {
      relation: 'conflicts',
      text: 'The custody acknowledgment records a specific transfer of TC-1976 and Sato’s signature at 07:42, before her bulletin was drafted at 07:55. That earlier documented account is in tension with the bulletin’s assertion that TC-1976 vanished on Arthur’s shift. The pair does not rule out a later movement, physically verify the capsule’s present location, or establish what Sato personally saw or intended.',
    },
    seal: {
      relation: 'unsettled',
      text: 'The inspection establishes the capsule’s observed location and intact tie. It does not establish when the capsule was moved or what Sato knew when she wrote the bulletin.',
    },
  },
};

export function readClaimTest(pair: ClaimTestPair): ClaimReading {
  const readings = DOCUMENTARY_READINGS[pair.source.id];
  if (Object.hasOwn(readings, pair.comparison.id)) return readings[pair.comparison.id];
  return pair.source.id === 'duty'
    ? { relation: 'unsettled', text: 'This comparison does not establish whether Arthur remained at the desk throughout the signed shift.' }
    : { relation: 'unsettled', text: 'This comparison does not establish whether the capsule vanished on Arthur’s shift.' };
}
