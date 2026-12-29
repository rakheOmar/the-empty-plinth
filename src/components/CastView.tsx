import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { CastId } from '@/types/game';
import { CAST_ROSTER } from '@/lib/constants';
import { DitherAvatar } from '@/components/DitherAvatar';

export interface CastViewProps {
  selectedCast: CastId;
  onSelectCast: (castId: CastId) => void;
}

export function CastView({ selectedCast, onSelectCast }: CastViewProps) {
  return (
    <ToggleGroup
      type="single"
      value={selectedCast}
      onValueChange={(next) => {
        if (next) onSelectCast(next as CastId);
      }}
      className="cast-grid w-full"
      aria-label="Case cast members"
    >
      {CAST_ROSTER.map((member) => (
        <ToggleGroupItem
          key={member.id}
          value={member.id}
          className="cast-item h-auto w-full justify-start"
          aria-label={`${member.name}, ${member.role}`}
        >
          <DitherAvatar id={member.id} size={30} />
          <span style={{ minWidth: 0 }}>
            <span className="cast-name">{member.name}</span>
            <span className="cast-role">{member.role}</span>
          </span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
