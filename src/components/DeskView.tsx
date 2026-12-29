import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { NavRoute, Notebook } from '@/types/game';
import { FINDING_LABELS } from '@/lib/constants';
import { DitherAvatar } from '@/components/DitherAvatar';
import { Check } from '@/components/Icons';

export interface DeskViewProps {
  notebook: Notebook | null;
  introStep: 0 | 1 | 2 | null;
  onIntroNext: () => void;
  onIntroSkip: () => void;
  onNavigate: (route: NavRoute) => void;
}

const INTRO_BEATS = [
  {
    id: 'scene' as const,
    heading: '08:15 — The empty plinth',
    avatar: null,
    role: '',
    body: 'A cold pipe drips onto Shelf B-2 inside Alderbrook Civic Hall. The 1976 time capsule, TC-1976, should be sitting there for this morning’s ceremony. Instead, only a rectangle in the dust remains.',
    nextLabel: 'Next',
  },
  {
    id: 'mara' as const,
    heading: 'Mara Vale',
    avatar: 'mara' as const,
    role: 'Compliance investigator · You',
    body: 'You are here to verify what happened before the press arrives. Curator Mina Sato already asked whether Edna Reyes’s sealed reel can wait until after lunch. Put only what you can prove on the public record.',
    nextLabel: 'Seat witness',
  },
  {
    id: 'arthur' as const,
    heading: 'Arthur Bell',
    avatar: 'arthur' as const,
    role: 'Evening guard · Across the desk',
    body: 'Arthur just sat down across from you. He worked the front desk from 18:00 to 20:00 last night and signed that he never left it. The west door logs tell a different story.',
    nextLabel: 'Begin investigation',
  },
] as const;

export function DeskView({
  notebook,
  introStep,
  onIntroNext,
  onIntroSkip,
  onNavigate,
}: DeskViewProps) {
  if (introStep !== null) {
    const beat = INTRO_BEATS[introStep];
    return (
      <div className="cold-open" aria-label={`Introduction step ${introStep + 1} of 3`}>
        <Card size="sm" className="archival-surface-card mb-3 ring-0">
          <CardContent className="p-3.5">
            <div className="cold-open-head">
              {beat.avatar ? (
                <DitherAvatar id={beat.avatar} size={36} />
              ) : (
                <img className="cold-open-mark" src="/assets/icon.svg" alt="" />
              )}
              <div className="cold-open-title-wrap">
                <h2 className="cold-open-heading">{beat.heading}</h2>
                {beat.role && <span className="cold-open-role">{beat.role}</span>}
              </div>
            </div>
            <p className="cold-open-copy">{beat.body}</p>
          </CardContent>
        </Card>

        <div className="cold-open-dots" aria-hidden="true">
          {INTRO_BEATS.map((b, i) => (
            <span key={b.id} className={i === introStep ? 'active' : undefined} />
          ))}
        </div>

        <div className="btn-row">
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
          {introStep === 2
            ? 'Enter to begin · Esc to skip'
            : 'Enter to continue · Esc to skip'}
        </p>
      </div>
    );
  }

  const findings = (notebook?.findings ?? []).filter((f) => f.id !== 'public-june');
  const cardsCount = notebook ? notebook.cards.length : '—';
  const leadsCount = notebook ? notebook.leads.length : '—';

  return (
    <>
      <div className="desk-cast-strip" aria-label="Who is at the desk">
        <div className="desk-cast-item">
          <DitherAvatar id="mara" size={28} />
          <div className="desk-cast-meta">
            <span className="desk-cast-name">Mara Vale</span>
            <span className="desk-cast-role">Investigator · You</span>
          </div>
        </div>
        <div className="desk-cast-item">
          <DitherAvatar id="arthur" size={28} />
          <div className="desk-cast-meta">
            <span className="desk-cast-name">Arthur Bell</span>
            <span className="desk-cast-role">Evening guard · Seated</span>
          </div>
        </div>
      </div>

      <p className="opening-copy">{notebook?.opening ?? 'Loading case file…'}</p>
      <p className="desk-lead-hint">
        Arthur Bell is waiting across the desk. Start with the open leads, or speak with him directly.
      </p>

      <Card size="sm" className="archival-surface-card mb-4 ring-0" aria-label="Case progress">
        <CardContent className="p-1.5 flex flex-col gap-0.5">
          {findings.length > 0 ? (
            findings.map((f) => {
              const done = Boolean(f.available);
              const label = FINDING_LABELS[f.id] ?? f.id;
              return (
                <div key={f.id} className={done ? 'check-item done' : 'check-item'}>
                  <span className="check-ring" aria-hidden="true">
                    {done && <Check size={10} weight="bold" aria-hidden="true" />}
                  </span>
                  <span>{label}</span>
                  <span className="check-status">{done ? 'Verified' : 'Open'}</span>
                </div>
              );
            })
          ) : (
            <div className="check-item">
              <span className="check-ring" aria-hidden="true" />
              <span>Opening notebook…</span>
            </div>
          )}
        </CardContent>
      </Card>
      <div className="btn-row">
        <Button type="button" onClick={() => onNavigate('leads')}>
          Check leads ({leadsCount})
        </Button>
        <Button type="button" variant="secondary" onClick={() => onNavigate('witness')}>
          Talk to Arthur
        </Button>
      </div>
      {notebook && (
        <p className="view-meta desk-hint">
          {cardsCount} exhibits on file · click any object on the desk
        </p>
      )}
    </>
  );
}
