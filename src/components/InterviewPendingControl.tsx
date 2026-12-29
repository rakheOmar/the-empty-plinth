import { Button } from '@/components/ui/button';
import { WITNESS_NAME } from '@/lib/constants';
import type { WitnessId } from '@/types/game';
import { Clock, X } from '@phosphor-icons/react';

export function InterviewPendingControl({ witness, onCancel }: { witness: WitnessId; onCancel?: () => void }) {
  return (
    <section className="interview-pending-control" aria-label="Current interview">
      <Clock size={17} weight="regular" aria-hidden="true" />
      <span className="interview-pending-copy">
        <strong>{WITNESS_NAME[witness]}</strong>
        <span>{onCancel ? 'Waiting for testimony' : 'Finishing interview…'}</span>
      </span>
      {onCancel && <Button type="button" variant="secondary" className="interview-cancel-button" onClick={onCancel}>
        <X size={14} aria-hidden="true" /> Cancel interview
      </Button>}
    </section>
  );
}
