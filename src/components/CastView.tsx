import type { CastId } from '@/types/game';
import { CAST_ROSTER } from '@/lib/constants';
import { DitherAvatar } from '@/components/DitherAvatar';

export interface CastViewProps {
  selectedCast: CastId;
  onSelectCast: (castId: CastId) => void;
}

export function CastView({ selectedCast, onSelectCast }: CastViewProps) {
  return (
    <div className="cast-grid">
      {CAST_ROSTER.map((member) => (
        <button
          key={member.id}
          type="button"
          className="cast-item"
          aria-pressed={member.id === selectedCast}
          onClick={() => onSelectCast(member.id)}
        >
          <DitherAvatar id={member.id} size={30} />
          <span style={{ minWidth: 0 }}>
            <span className="cast-name">{member.name}</span>
            <span className="cast-role">{member.role}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
