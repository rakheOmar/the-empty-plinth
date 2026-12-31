import { Button } from '@/components/ui/button';
import type { NavRoute, Notebook, RenderMode, WitnessId } from '@/types/game';
import { CAST_ROSTER, FINDING_LABELS, WITNESS_NAME } from '@/lib/constants';
import { getDeskGuidance } from '@/lib/investigation-guidance';
import { CaretRight, Check } from '@/components/Icons';
import { ArrowCounterClockwise, CaretDown, ChatCircleDots, Files, FolderOpen } from '@phosphor-icons/react';
import '@/styles/polish-desk-cast.css';

export interface DeskViewProps {
  notebook: Notebook | null;
  closed?: boolean;
  introStep: 0 | 1 | 2 | null;
  seatedWitness: WitnessId;
  renderMode: RenderMode;
  onIntroNext: () => void;
  onIntroSkip: () => void;
  onNavigate: (route: NavRoute) => void;
  onStartNewCase?: () => void;
  newCaseDisabled?: boolean;
}

const INTRO_BEATS = [
  {
    id: 'scene' as const,
    heading: 'The empty plinth',
    eyebrow: '08:15 · Alderbrook Civic Hall',
    role: '',
    body: 'A cold pipe drips onto Shelf B-2 inside Alderbrook Civic Hall. The 1976 time capsule, TC-1976, should be sitting there for this morning’s ceremony. Instead, only a rectangle in the dust remains.',
    nextLabel: 'Next',
  },
  {
    id: 'mara' as const,
    heading: 'Mara Vale',
    eyebrow: 'Investigator introduction',
    role: 'Compliance investigator · You',
    body: 'You are here to verify what happened before the press arrives. Curator Mina Sato already asked whether Edna Reyes’s sealed reel can wait until after lunch. Put only what you can prove on the public record.',
    nextLabel: 'Seat witness',
  },
  {
    id: 'arthur' as const,
    heading: 'Arthur Bell',
    eyebrow: 'Witness introduction',
    role: 'Evening guard · Across the desk',
    body: 'Arthur just sat down across from you. He worked the front desk from 18:00 to 20:00 last night and signed that he never left it. Check his account against the records.',
    nextLabel: 'Begin investigation',
  },
] as const;

export function DeskView({
  notebook,
  closed = Boolean(notebook?.filed),
  introStep,
  seatedWitness,
  renderMode,
  onIntroNext,
  onIntroSkip,
  onNavigate,
  onStartNewCase,
  newCaseDisabled,
}: DeskViewProps) {
  if (!closed && introStep !== null) {
    const beat = INTRO_BEATS[introStep];
    return (
      <section className="narrative-view cold-open case-dossier-intro" aria-label={`Introduction step ${introStep + 1} of 3`}>
        <article key={beat.id} className="narrative-paper narrative-intro-sheet">
          <header className="cold-open-head">
            <div className="dossier-kicker">
              <span>{beat.eyebrow}</span>
              <span className="dossier-index" aria-hidden="true">{String(introStep + 1).padStart(2, '0')}</span>
            </div>
            <h2 className="cold-open-heading">{beat.heading}</h2>
            {beat.role && <p className="cold-open-role">{beat.role}</p>}
          </header>
          <p className="cold-open-copy">{beat.body}</p>
          <div className="narrative-intro-footer">
            <span className="narrative-folio-number">Introduction · {introStep + 1} of {INTRO_BEATS.length}</span>
            <div className="narrative-intro-progress" aria-hidden="true">
              {INTRO_BEATS.map((b, i) => (
                <span
                  key={b.id}
                  data-progress={i === introStep ? 'current' : i < introStep ? 'complete' : 'pending'}
                />
              ))}
            </div>
          </div>
        </article>

        <div className="btn-row narrative-actions">
          <Button type="button" onClick={onIntroNext}>
            {beat.nextLabel}
          </Button>
          {introStep < 2 && (
            <Button type="button" variant="secondary" onClick={onIntroSkip}>
              Skip intro
            </Button>
          )}
        </div>
        <p className="view-meta desk-hint">
          <kbd>Enter</kbd> {introStep === 2 ? 'to begin' : 'to continue'} · <kbd>Esc</kbd> to skip
        </p>
      </section>
    );
  }

  const seatedName = WITNESS_NAME[seatedWitness];
  const seatedRole = CAST_ROSTER.find((member) => member.id === seatedWitness)?.role ?? 'Witness';
  const findings = (notebook?.findings ?? []).filter((f) => f.id !== 'public-june');
  const verified = findings.filter((finding) => Boolean(finding.available)).length;
  const cardsCount = notebook ? notebook.cards.length : '—';
  const leadsCount = notebook ? notebook.leads.length : '—';
  const nextStep = closed ? 'The investigation has been filed and closed. The case file remains available to review.' : getDeskGuidance(notebook);

  return (
    <section className="narrative-view narrative-desk">
      <header className="desk-dossier-heading">
        <div className="dossier-kicker">
          <span>Case briefing</span>
        </div>
        <h2 className="dossier-title">The missing time capsule</h2>
      </header>

      <div className="btn-row narrative-actions desk-action-line" aria-label={closed ? 'Review closed case' : 'Continue investigation'}>
        <Button type="button" onClick={() => onNavigate(closed ? 'report' : 'leads')}>
          <FolderOpen size={17} aria-hidden="true" />
          {closed ? 'Filed report' : <>Check leads ({leadsCount})</>}
          <CaretRight size={13} className="dossier-action-arrow" aria-hidden="true" />
        </Button>
        <Button type="button" variant="secondary" onClick={() => onNavigate(closed ? 'evidence' : 'witness')}>
          <ChatCircleDots size={17} aria-hidden="true" />
          {closed ? 'Review exhibits' : <>Talk to {seatedName.split(' ')[0]}</>}
        </Button>
        {!closed && renderMode === '3d' && (
          <p className="desk-hint">In 3D, the file tray opens Leads and the witness chair opens Interview. The notebook tabs work too.</p>
        )}
      </div>

      {nextStep && <p className="opening-copy desk-next-step">{nextStep}</p>}

      <dl className="desk-cast-strip" aria-label="Who is at the desk">
        <div className="desk-cast-item">
          <dt className="desk-cast-role">Investigator · You</dt>
          <dd className="desk-cast-name">Mara Vale</dd>
        </div>
        <div className="desk-cast-item">
          <dt className="desk-cast-role">Seated · {seatedRole}</dt>
          <dd className="desk-cast-name">{seatedName}</dd>
        </div>
      </dl>

      <details className="narrative-ledger desk-progress-ledger">
        <summary className="desk-progress-summary">
          <span className="desk-progress-title">{closed ? 'Core findings at filing' : 'Core findings'}</span>
          <span className="desk-progress-count" aria-live="polite">
            {notebook ? <><strong>{verified}</strong> of {findings.length}<span className="sr-only"> core findings</span> verified</> : 'Opening notebook…'}
          </span>
          <CaretDown size={16} className="desk-progress-caret" aria-hidden="true" />
          {findings.length > 0 && (
            <span className="desk-progress-meter" aria-hidden="true">
              {findings.map((finding) => (
                <span key={finding.id} data-verified={Boolean(finding.available)} />
              ))}
            </span>
          )}
        </summary>
        <ul className="narrative-checklist">
          {findings.length > 0 ? (
            findings.map((finding) => {
              const done = Boolean(finding.available);
              const label = FINDING_LABELS[finding.id] ?? finding.id;
              return (
                <li key={finding.id} className={done ? 'check-item done' : 'check-item'}>
                  <span className="check-ring" aria-hidden="true">
                    {done && <Check size={10} weight="bold" aria-hidden="true" />}
                  </span>
                  <span>{label}</span>
                  <span className="check-status">{done ? 'Verified' : closed ? 'Unresolved' : 'Open'}</span>
                </li>
              );
            })
          ) : (
            <li className="check-item">
              <span className="check-ring" aria-hidden="true" />
              <span>Opening notebook…</span>
            </li>
          )}
        </ul>
      </details>

      <article className="desk-brief" aria-labelledby="desk-brief-title">
        <h3 id="desk-brief-title">Opening record</h3>
        <p className="opening-copy">{notebook?.opening ?? 'Loading case file…'}</p>
      </article>

      {notebook && (
        <div className="desk-record-footer">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onNavigate('evidence')}
            className="desk-record-link"
          >
            <Files size={17} aria-hidden="true" />
            <span>{cardsCount} {notebook.cards.length === 1 ? 'exhibit' : 'exhibits'} on file</span>
            <CaretRight size={15} aria-hidden="true" />
          </Button>
        </div>
      )}
      {!closed && onStartNewCase && (
        <div className="desk-restart-action">
          <Button type="button" variant="ghost" disabled={newCaseDisabled} onClick={onStartNewCase}>
            <ArrowCounterClockwise size={15} aria-hidden="true" /> Restart investigation
          </Button>
        </div>
      )}
    </section>
  );
}
