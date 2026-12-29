import type { ToastState } from '@/types/game';
import { X } from '@/components/Icons';

export interface ToastBannerProps {
  toast: ToastState | null;
  onDismiss: () => void;
}

export function ToastBanner({ toast, onDismiss }: ToastBannerProps) {
  if (!toast) return null;
  return (
    <div
      className={`toast ${toast.type}`}
      role={toast.type === 'error' ? 'alert' : 'status'}
      aria-live={toast.type === 'error' ? 'assertive' : 'polite'}
    >
      <p>{toast.text}</p>
      <button
        type="button"
        className="icon-btn"
        aria-label="Dismiss message"
        onClick={onDismiss}
      >
        <X size={14} weight="regular" aria-hidden="true" />
      </button>
    </div>
  );
}
