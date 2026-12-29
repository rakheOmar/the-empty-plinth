import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { CastId, Notebook, RenderMode, WitnessId } from '@/types/game';
import { CARD_CHARACTER, CAST_ROSTER } from '@/lib/constants';
import { CaretRight } from '@/components/Icons';
import { CaretDown, ChatCircleDots, Cube, Files, Lock } from '@phosphor-icons/react';

export interface CastViewProps {
  selectedCast: CastId;
  renderMode: RenderMode;
  notebook: Notebook | null;
  closed?: boolean;
  onSelectCast: (castId: CastId) => void;
  onEnable3D: () => void;
  onOpenWitness: (id: WitnessId) => void;
  onOpenExhibit: (id: string) => void;
}

const ROSTER_GROUPS = [
  { group: 'Witness', label: 'Witness profiles' },
  { group: 'Cast', label: 'Other case figures' },
] as const;

export function CastView({
  selectedCast,
  renderMode,
  notebook,
  closed = Boolean(notebook?.filed),
  onSelectCast,
  onEnable3D,
  onOpenWitness,
  onOpenExhibit,
}: CastViewProps) {
  const selected = CAST_ROSTER.find((member) => member.id === selectedCast) ?? CAST_ROSTER[0];
  const selectedIndex = CAST_ROSTER.indexOf(selected) + 1;
  const witness = notebook?.witnesses.find(({ id }) => id === selected.id);
  const exhibits = notebook?.cards.filter(({ id }) => CARD_CHARACTER[id] === selected.id) ?? [];
  const entryCount = witness ? notebook?.transcript[witness.id]?.length ?? 0 : 0;
  const still = renderMode === 'static';
  const witnessStatus = selected.group !== 'Witness'
    ? 'Case figure'
    : !notebook
      ? 'Opening notebook…'
      : witness?.available
        ? closed ? 'Record available' : 'Interview available'
        : 'Interview locked';

  return (
    <section className="narrative-view narrative-cast" aria-label="Case cast">
      <article className="cast-profile-inspector" aria-label="Selected figure">
        <header className="cast-profile-head">
          <div className="dossier-kicker">
            <span>Figure {String(selectedIndex).padStart(2, '0')} / {CAST_ROSTER.length}</span>
            <span className="cast-profile-status" data-available={Boolean(witness?.available)}>
              {selected.group === 'Witness' && notebook && !witness?.available && (
                <Lock weight="regular" size={13} aria-hidden="true" />
              )}
              {witnessStatus}
            </span>
          </div>
          <div className="cast-profile-identity" aria-live="polite">
            <h2 className="dossier-title">{selected.name}</h2>
            <p>{selected.role}</p>
          </div>
        </header>

        {witness?.available && (
          <dl className="cast-profile-record">
            <div><dt>Pass</dt><dd>{witness.pass}</dd></div>
            <div><dt>Recorded {entryCount === 1 ? 'statement' : 'statements'}</dt><dd>{entryCount}</dd></div>
          </dl>
        )}

        {(still || witness?.available) && (
          <div className="cast-profile-actions">
            {still && (
              <Button type="button" onClick={onEnable3D}>
                <Cube size={17} aria-hidden="true" /> View 3D portrait
              </Button>
            )}
            {witness?.available && (
              <Button type="button" variant={still ? 'secondary' : 'default'} onClick={() => onOpenWitness(witness.id)}>
                <ChatCircleDots size={17} aria-hidden="true" /> {closed ? 'Review testimony' : 'Interview'}
              </Button>
            )}
          </div>
        )}

        <p className="cast-profile-mode">
          {still ? 'Portrait requires 3D.' : 'Drag the portrait to rotate.'}
        </p>

        {notebook && exhibits.length > 0 ? (
          <details className="cast-profile-exhibits" key={selected.id}>
            <summary>
              <Files size={17} aria-hidden="true" />
              <span>Linked exhibits</span>
              <span className="cast-profile-exhibit-count">{exhibits.length}</span>
              <CaretDown className="cast-profile-disclosure" size={15} aria-hidden="true" />
            </summary>
            <ul>
              {exhibits.map((card) => (
                <li key={card.id}>
                  <Button type="button" variant="ghost" onClick={() => onOpenExhibit(card.id)}>
                    <span>{card.title}</span>
                    <CaretRight size={15} aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          </details>
        ) : (
          <p className="cast-profile-no-records">
            <Files size={16} aria-hidden="true" />
            {notebook ? 'No collected exhibits linked to this figure.' : 'Opening case records…'}
          </p>
        )}
      </article>

      <ToggleGroup
        type="single"
        orientation="vertical"
        value={selectedCast}
        onValueChange={(next) => {
          if (next) onSelectCast(next as CastId);
        }}
        onKeyDown={(event) => {
          if (event.defaultPrevented || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
          const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[data-slot="toggle-group-item"]'));
          const index = buttons.indexOf(event.target as HTMLButtonElement);
          if (index < 0) return;
          event.preventDefault();
          const next = (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
          buttons[next]?.focus();
        }}
        className="cast-grid w-full"
        aria-label="Case cast members"
      >
        {ROSTER_GROUPS.map(({ group, label }) => (
          <section className="narrative-roster-group" key={group} aria-label={label}>
            <h2><span>{label}</span><span aria-hidden="true">{CAST_ROSTER.filter((member) => member.group === group).length}</span></h2>
            <div className="narrative-roster-list">
              {CAST_ROSTER.map((member, index) => {
                if (member.group !== group) return null;
                const locked = member.group === 'Witness' && notebook && !notebook.witnesses.some(({ id, available }) => id === member.id && available);
                return (
                  <ToggleGroupItem
                    key={member.id}
                    value={member.id}
                    className="cast-item h-auto w-full justify-start"
                    aria-label={member.name + ', ' + member.role + (locked ? ', interview locked' : '')}
                  >
                    <span className="cast-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                    <span className="narrative-roster-person">
                      <span className="cast-name">{member.name}</span>
                      <span className="cast-role">{member.role}</span>
                    </span>
                    <span className="narrative-roster-indicator" aria-hidden="true">
                      {selectedCast === member.id ? <CaretRight size={16} /> : locked ? <Lock size={14} /> : null}
                    </span>
                  </ToggleGroupItem>
                );
              })}
            </div>
          </section>
        ))}
      </ToggleGroup>
    </section>
  );
}
