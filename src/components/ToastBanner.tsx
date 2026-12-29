import { Alert, AlertAction, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { ToastState } from '@/types/game';
import { CheckCircle, Info, WarningCircle, X } from '@phosphor-icons/react';

export interface ToastBannerProps {
  toast: ToastState | null;
  onDismiss: () => void;
}

export function ToastBanner({ toast, onDismiss }: ToastBannerProps) {
  if (!toast) return null;
  const isError = toast.type === 'error';
  const Icon = isError ? WarningCircle : toast.type === 'info' ? Info : CheckCircle;

  return (
    <Alert
      key={`${toast.type}:${toast.text}`}
      variant={isError ? 'destructive' : 'default'}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      className={`archival-alert archival-alert-${toast.type}`}
    >
      <Icon className="toast-banner-icon" size={18} weight="regular" aria-hidden="true" />
      <AlertDescription className="toast-banner-text text-inherit">
        {toast.text}
      </AlertDescription>
      <AlertAction className="toast-banner-action">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="toast-banner-dismiss text-current"
          aria-label="Dismiss message"
          onClick={onDismiss}
        >
          <X size={13} weight="regular" aria-hidden="true" />
        </Button>
      </AlertAction>
    </Alert>
  );
}
