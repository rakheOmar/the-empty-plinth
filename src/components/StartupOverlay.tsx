import { useEffect, useRef } from 'react';
import { Check, CircleNotch, WarningCircle } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import type { PrefetchProgress } from '@/lib/asset-prefetch';
import type { ModelStatus } from '@/lib/browser-minico/client';
import type { TrackingConsent } from '@/lib/tracker';
import type { EngineLifecycle } from '@/types/game';

export interface StartupOverlayProps {
  open: boolean;
  engineLifecycle: EngineLifecycle;
  stagePrefetch: PrefetchProgress;
  minicoStatus: ModelStatus;
  hasLocalMinico: boolean;
  overallPercent: number;
  currentActivity: string;
  allReady: boolean;
  canEnter: boolean;
  trackingConsent: TrackingConsent;
  onSetTrackingConsent: (consent: 'granted' | 'denied') => void;
  onEnter: () => void;
}

type StepTone = 'done' | 'active' | 'warn';

function StatusIcon({ tone }: { tone: StepTone }) {
  if (tone === 'done') return <Check size={14} weight="fill" className="startup-step-icon done" aria-hidden="true" />;
  if (tone === 'warn') return <WarningCircle size={14} weight="fill" className="startup-step-icon warn" aria-hidden="true" />;
  return <CircleNotch size={14} weight="fill" className="startup-step-icon spinning" aria-hidden="true" />;
}

export function StartupOverlay({
  open,
  engineLifecycle,
  stagePrefetch,
  minicoStatus,
  hasLocalMinico,
  overallPercent,
  currentActivity,
  allReady,
  canEnter,
  trackingConsent,
  onSetTrackingConsent,
  onEnter,
}: StartupOverlayProps) {
  const cardRef = useRef<HTMLDialogElement>(null);
  const enterRef = useRef<HTMLButtonElement>(null);
  const clampedPercent = Math.max(0, Math.min(100, Math.round(overallPercent)));

  useEffect(() => {
    if (!open) return;
    if (allReady && enterRef.current) enterRef.current.focus({ preventScroll: true });
    else cardRef.current?.focus({ preventScroll: true });
  }, [open, allReady]);

  if (!open) return null;

  const engineTone: StepTone = engineLifecycle === 'ready' ? 'done' : engineLifecycle === 'fatal_error' ? 'warn' : 'active';
  const engineText = engineLifecycle === 'ready' ? 'Ready' : engineLifecycle === 'fatal_error' ? 'Unavailable' : 'Starting…';

  const stageTone: StepTone = stagePrefetch.status === 'ready' || stagePrefetch.status === 'skipped'
    ? 'done'
    : stagePrefetch.status === 'error' ? 'warn' : 'active';
  const stageText = stagePrefetch.status === 'ready'
    ? `Cached (${stagePrefetch.loadedFiles}/${stagePrefetch.totalFiles})`
    : stagePrefetch.status === 'skipped'
      ? 'Skipped (Still mode)'
      : stagePrefetch.status === 'error'
        ? 'Will load on demand'
        : stagePrefetch.totalFiles > 0
          ? `${stagePrefetch.percent}% · ${stagePrefetch.loadedFiles}/${stagePrefetch.totalFiles}`
          : 'Reading manifest…';

  const minicoTone: StepTone = !hasLocalMinico || minicoStatus.phase === 'ready'
    ? 'done'
    : minicoStatus.phase === 'error' ? 'warn' : 'active';
  const minicoText = !hasLocalMinico
    ? 'External server'
    : minicoStatus.phase === 'ready'
      ? minicoStatus.saved ? 'Ready (saved)' : 'Ready (session)'
      : minicoStatus.phase === 'loading'
        ? minicoStatus.percent < 100 ? `Downloading ${minicoStatus.percent}%` : 'Starting WebGPU…'
        : minicoStatus.phase === 'error'
          ? 'Offline · records only'
          : 'Starting download…';

  const enterLabel = engineLifecycle === 'fatal_error'
    ? 'Inspect error'
    : allReady
      ? 'Enter Alderbrook Hall'
      : canEnter
        ? 'Enter while loading'
        : 'Preparing case…';

  return (
    <div className="startup-overlay">
      <dialog
        ref={cardRef}
        open
        className="startup-card"
        tabIndex={-1}
        aria-modal="true"
        aria-labelledby="startup-title"
        aria-describedby="startup-setting"
        onCancel={(e) => {
          e.preventDefault();
          if (canEnter) onEnter();
        }}
      >
        <header className="startup-header">
          <div className="startup-brand">
            <img src="/assets/icon.svg" width={32} height={32} alt="" />
            <span>The Empty Plinth</span>
          </div>
          <h1 id="startup-title" className="startup-title">
            Alderbrook Civic Hall, morning after
          </h1>
          <p id="startup-setting" className="startup-setting">
            A brass-and-oak time capsule vanished from Shelf B-2 overnight. As Mara Vale, check the hall’s records
            against what people say, and file only what holds up.
          </p>
        </header>

        <section className="startup-progress" aria-label="Preparing investigation">
          <div className="startup-progress-head">
            <span className="startup-activity" role="status" aria-live="polite">{currentActivity}</span>
            <span className="startup-percent" aria-hidden="true">Overall {clampedPercent}%</span>
          </div>
          <div
            className="startup-bar"
            role="progressbar"
            aria-label="Overall preparation progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={clampedPercent}
          >
            <div className="startup-bar-fill" style={{ width: `${clampedPercent}%` }} />
          </div>
          <ul className="startup-steps">
            <li>
              <StatusIcon tone={engineTone} />
              <span className="startup-step-name">Case engine</span>
              <span className="startup-step-value">{engineText}</span>
            </li>
            <li>
              <StatusIcon tone={stageTone} />
              <span className="startup-step-name">3D desk &amp; witness models</span>
              <span className="startup-step-value">{stageText}</span>
            </li>
            <li>
              <StatusIcon tone={minicoTone} />
              <span className="startup-step-name">Minico M2.1 (on-device)</span>
              <span className="startup-step-value">{minicoText}</span>
            </li>
          </ul>
          {hasLocalMinico && minicoStatus.phase === 'loading' && (
            <p className="startup-note">
              Downloading ~1.4 GB into your browser (resumable and checked on arrival).
              Your questions and evidence stay on this device.
            </p>
          )}
          {hasLocalMinico && minicoStatus.phase === 'error' && (
            <p className="startup-note warn" role="alert">
              {minicoStatus.message} You can still solve the case from the records alone.
            </p>
          )}
        </section>

        <section className="startup-tracker" aria-labelledby="startup-tracker-heading">
          <div className="startup-tracker-copy">
            <h2 id="startup-tracker-heading">Optional play tracking</h2>
            <p>
              Share anonymous progress (screens opened, exhibits found, case filed) and basic visit info
              (referrer, locale, timezone)? Your questions and testimony are never sent.
            </p>
          </div>
          <div className="startup-tracker-actions" role="group" aria-label="Tracking preference">
            <Button
              type="button"
              size="sm"
              variant={trackingConsent === 'granted' ? 'default' : 'secondary'}
              aria-pressed={trackingConsent === 'granted'}
              onClick={() => onSetTrackingConsent('granted')}
            >
              Allow tracking
            </Button>
            <Button
              type="button"
              size="sm"
              variant={trackingConsent === 'denied' ? 'default' : 'secondary'}
              aria-pressed={trackingConsent === 'denied'}
              onClick={() => onSetTrackingConsent('denied')}
            >
              No thanks
            </Button>
          </div>
          <span className="startup-tracker-status" role="status">
            {trackingConsent === 'granted'
              ? 'Tracking enabled for this session.'
              : trackingConsent === 'denied'
                ? 'Tracking is off. Nothing is recorded.'
                : 'Off until you choose.'}
          </span>
        </section>

        <footer className="startup-footer">
          <Button
            ref={enterRef}
            type="button"
            className="startup-enter-btn"
            disabled={!canEnter}
            onClick={onEnter}
          >
            {enterLabel}
          </Button>
        </footer>
      </dialog>
    </div>
  );
}
