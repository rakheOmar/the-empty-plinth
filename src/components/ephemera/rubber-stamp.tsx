import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';

const INKS = {
  red: '#963f34',
  ink: '#3b4742',
  slate: '#545550',
  green: '#456353',
} as const;

export interface RubberStampProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  sub?: ReactNode;
  ink?: keyof typeof INKS | (string & {});
  rotate?: number;
  size?: 'sm' | 'md';
  animate?: boolean;
}

export function RubberStamp({
  children,
  sub,
  ink = 'ink',
  rotate = -5,
  size = 'sm',
  animate = true,
  className = '',
  style,
  ...props
}: RubberStampProps) {
  return (
    <div
      className={`eph-stamp archival-stamp ${className}`}
      data-size={size}
      data-animate={animate || undefined}
      style={{
        '--eph-r': `${rotate}deg`,
        color: INKS[ink as keyof typeof INKS] ?? ink,
        ...style,
      } as CSSProperties}
      {...props}
    >
      <span className="archival-stamp-inner">
        <span className="archival-stamp-label">{children}</span>
        {sub && <span className="archival-stamp-sub">{sub}</span>}
      </span>
    </div>
  );
}
