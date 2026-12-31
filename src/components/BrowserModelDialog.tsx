import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { ModelStatus } from '@/lib/browser-minico/client';

export function BrowserModelDialog({ open, onOpenChange, status, load, stop, busy }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  status: ModelStatus;
  load: () => void;
  stop: () => void;
  busy: boolean;
}) {
  const loading = status.phase === 'loading';
  const ready = status.phase === 'ready';
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="confirm-dialog-content model-dialog" showCloseButton={false}>
        <DialogTitle className="confirm-dialog-title">AI witnesses</DialogTitle>
        <DialogDescription className="confirm-dialog-desc">
          Minico M2.1 runs on this device. Questions and evidence stay in your browser.
        </DialogDescription>
        <div className="model-details">
          {loading ? (
            <>
              <p role="status">{status.percent < 100 ? `Loading model · ${status.percent}%` : 'Preparing the GPU…'}</p>
              <progress max={100} value={status.percent} aria-label="Loading Minico" />
              <p>Keep this tab open. You can search leads while Minico loads.</p>
            </>
          ) : ready ? (
            <p role="status">Ready to interview. {status.saved ? 'Model files saved in this browser.' : 'Not enough storage to save the model for next time.'}</p>
          ) : (
            <>
              <p>First load downloads about 1.4 GB from Hugging Face. This browser will reuse saved files when available. Requires WebGPU.</p>
              <p>You can solve the case using documents alone.</p>
              {status.phase === 'error' && <p role="alert">{status.message}</p>}
            </>
          )}
          <div className="model-links">
            <a href="/assets/minico/LICENSE.md" target="_blank" rel="noreferrer">Model license</a>
            <a href="/assets/minico/MODIFICATIONS.md" target="_blank" rel="noreferrer">Model credits</a>
          </div>
        </div>
        <div className="btn-row confirm-dialog-actions">
          {loading || ready ? (
            <>
              <Button variant="secondary" disabled={busy} onClick={stop}>{loading ? 'Cancel load' : 'Unload model'}</Button>
              <Button onClick={() => onOpenChange(false)}>Continue</Button>
            </>
          ) : (
            <>
              <Button variant="secondary" onClick={() => onOpenChange(false)}>Not now</Button>
              <Button onClick={load}>{status.phase === 'error' ? 'Retry' : 'Load Minico'}</Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
