import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import type { ConfirmModalState } from '@/types/game';
import { ArrowCounterClockwise, FileText, ShieldCheck, ShieldWarning } from '@phosphor-icons/react';

const confirmationIcons = {
  rewind: ArrowCounterClockwise,
  accept: ShieldCheck,
  decline: ShieldWarning,
  file: FileText,
  'new-case': ArrowCounterClockwise,
  'reload-case': ArrowCounterClockwise,
} as const;

export interface ConfirmDialogProps {
  modal: ConfirmModalState | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({ modal, onCancel, onConfirm }: ConfirmDialogProps) {
  const triggerRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const isOpen = modal !== null;
  const ModalIcon = modal && confirmationIcons[modal.kind];

  useEffect(() => {
    if (wasOpenRef.current && !isOpen) {
      const trigger = triggerRef.current;
      if (trigger?.isConnected && trigger !== document.body && !trigger.matches(':disabled') && !trigger.closest('[inert]')) {
        trigger.focus({ preventScroll: true });
      } else {
        document.querySelector<HTMLElement>('.nav-tab[aria-current="page"]')?.focus({ preventScroll: true });
      }
      triggerRef.current = null;
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      {modal && (
        <DialogContent
          showCloseButton={false}
          className="confirm-dialog-content"
          data-confirm-kind={modal.kind}
          onOpenAutoFocus={() => {
            if (document.activeElement instanceof HTMLElement) triggerRef.current = document.activeElement;
          }}
        >
          {ModalIcon && <span className="confirm-record-mark" aria-hidden="true"><ModalIcon size={22} weight="fill" /></span>}
          <DialogTitle className="confirm-dialog-title">{modal.title}</DialogTitle>
          <DialogDescription className="confirm-dialog-desc">
            {modal.message}
          </DialogDescription>
          <div className="btn-row confirm-dialog-actions">
            <Button type="button" variant="secondary" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="button" onClick={onConfirm}>
              {modal.okLabel ?? 'Continue'}
            </Button>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
