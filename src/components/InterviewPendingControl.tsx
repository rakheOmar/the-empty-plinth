import type { Ref } from 'react';
import { Button } from '@/components/ui/button';
import { WITNESS_NAME } from '@/lib/constants';
import type { WitnessId } from '@/types/game';
import { Clock, X } from '@phosphor-icons/react';

export function InterviewPendingControl({ witness, onCancel, cancelRef }: { witness: WitnessId; onCancel?: () => void; cancelRef?: Ref<HTMLButtonElement> }) {
  return (
    <section className="interview-pending-control" aria-label="Current interview">
      <Clock size={17} weight="regular" aria-hidden="true" />
      <span className="interview-pending-copy">
        <strong>{WITNESS_NAME[witness]}</strong>
        <span>{onCancel ? 'Waiting for testimony' : 'Finishing interview…'}</span>
      </span>
      {onCancel && <Button ref={cancelRef} type="button" variant="secondary" className="interview-cancel-button" onClick={onCancel}>
        <X size={14} aria-hidden="true" /> Cancel interview
      </Button>}
    </section>
  );
}
