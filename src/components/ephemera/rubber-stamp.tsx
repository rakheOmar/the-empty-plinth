import * as React from 'react';

const INKS = {
  red: '#42413e',
  ink: '#232321',
  slate: '#4f4e4b',
  green: '#2d2d2a',
} as const;

export interface RubberStampProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  sub?: React.ReactNode;
  ink?: keyof typeof INKS | (string & {});
  rotate?: number;
  size?: 'sm' | 'md';
  animate?: boolean;
}

const GRUNGE =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='g'><feTurbulence type='fractalNoise' baseFrequency='.7' numOctaves='3' seed='4' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -4 0 0 0 3.2'/></filter><rect width='100%' height='100%' filter='url(%23g)'/></svg>\") 0 0 / 300px 300px";

/**
 * Adapted from Ephemera (https://ephemera.kerrshift.com/) — speckled archival rubber stamp.
 */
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
  const color = INKS[ink as keyof typeof INKS] ?? ink;
  const sm = size === 'sm';

  return (
    <div
      className={`eph-stamp inline-flex select-none items-center justify-center ${className}`}
      style={
        {
          '--eph-r': `${rotate}deg`,
          transform: `rotate(${rotate}deg)`,
          color,
          mixBlendMode: 'multiply',
          mask: GRUNGE,
          WebkitMask: GRUNGE,
          animation: animate ? 'eph-thud .42s cubic-bezier(.2,.7,.3,1) both' : undefined,
          ...style,
        } as React.CSSProperties
      }
      {...props}
    >
      <div
        className={sm ? 'rounded-[4px] p-[2px]' : 'rounded-[6px] p-[4px]'}
        style={{ border: `${sm ? 2 : 3.5}px solid currentColor` }}
      >
        <div
          className={
            sm
              ? 'flex flex-col items-center justify-center rounded-[2px] px-2 py-[3px]'
              : 'flex flex-col items-center justify-center rounded-[3px] px-3.5 py-1.5'
          }
          style={{ border: '1px solid currentColor' }}
        >
          <span
            className={
              sm
                ? 'whitespace-nowrap text-[11px] font-semibold leading-none tracking-[0.03em]'
                : 'whitespace-nowrap text-[17px] font-semibold leading-none tracking-[0.02em]'
            }
          >
            {children}
          </span>
          {sub && (
            <span
              className={
                sm
                  ? 'mt-0.5 whitespace-nowrap text-[9px] font-medium tracking-[0.02em] opacity-80'
                  : 'mt-1 whitespace-nowrap text-[10px] font-medium tracking-[0.03em] opacity-80'
              }
            >
              {sub}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
