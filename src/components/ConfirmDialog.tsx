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
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="btn-primary" onClick={onConfirm}>
            {modal?.okLabel ?? 'Continue'}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
