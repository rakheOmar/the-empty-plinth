import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import type { ConfirmModalState } from '@/types/game';

export interface ConfirmDialogProps {
  modal: ConfirmModalState | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({ modal, onCancel, onConfirm }: ConfirmDialogProps) {
  return (
    <Dialog
      open={modal !== null}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <DialogContent showCloseButton={false} className="confirm-dialog-content">
        <DialogTitle className="confirm-dialog-title">{modal?.title ?? ''}</DialogTitle>
        <DialogDescription className="confirm-dialog-desc">
          {modal?.message ?? ''}
        </DialogDescription>
        <div className="btn-row" style={{ marginTop: 16 }}>
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" onClick={onConfirm}>
            {modal?.okLabel ?? 'Continue'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
