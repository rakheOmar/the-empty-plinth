import { Alert, AlertAction, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { ToastState } from '@/types/game';
import { X } from '@/components/Icons';

export interface ToastBannerProps {
  toast: ToastState | null;
  onDismiss: () => void;
}

export function ToastBanner({ toast, onDismiss }: ToastBannerProps) {
  if (!toast) return null;
  const isError = toast.type === 'error';

  return (
    <Alert
      variant={isError ? 'destructive' : 'default'}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      className={isError ? 'archival-alert archival-alert-error' : 'archival-alert archival-alert-ok'}
    >
      <AlertDescription className="text-[12.5px] leading-[1.4] text-inherit">
        {toast.text}
      </AlertDescription>
      <AlertAction className="top-1.5 right-1.5">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="size-6 text-current opacity-75 hover:opacity-100"
          aria-label="Dismiss message"
          onClick={onDismiss}
        >
          <X size={13} weight="regular" aria-hidden="true" />
        </Button>
      </AlertAction>
    </Alert>
  );
}
