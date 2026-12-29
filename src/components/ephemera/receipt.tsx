import * as React from 'react';

export type ReceiptMetaRow = { label: string; value: string };
export type ReceiptLine = { label: string; value: string };

export interface ReceiptProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  subtitle?: string;
  meta?: ReceiptMetaRow[];
  lines: ReceiptLine[];
  footer?: string;
  barcode?: string | false;
  print?: boolean;
}

const NOISE =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .075 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";

const ZIGZAG =
  'conic-gradient(from 135deg at top, #0000, #000 1deg 89deg, #0000 90deg) top / 10px 51% repeat-x, conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) bottom / 10px 51% repeat-x';

function Barcode({ value, height = 28 }: { value: string; height?: number }) {
  const bars = React.useMemo(() => {
    let h = 2166136261;
    const widths: number[] = [];
    for (let i = 0; i < value.length * 5 + 24; i++) {
      h ^= value.charCodeAt(i % value.length) + i;
      h = Math.imul(h, 16777619) >>> 0;
      widths.push((h % 3) + 1);
    }
    return widths;
  }, [value]);

  let x = 0;
  const rects: React.ReactNode[] = [];
  bars.forEach((w, i) => {
    if (i % 2 === 0) rects.push(<rect key={i} x={x} y={0} width={w} height={height} />);
    x += w;
  });

  return (
    <svg
      viewBox={`0 0 ${x} ${height}`}
      preserveAspectRatio="none"
      width="100%"
      height={height}
      fill="currentColor"
      aria-hidden="true"
    >
      {rects}
    </svg>
  );
}

/**
 * Adapted from Ephemera (https://ephemera.kerrshift.com/) — neutral archival paper receipt.
 */
export function Receipt({
  title,
  subtitle,
  meta,
  lines,
  footer,
  barcode,
  print = true,
  className = '',
  style,
  ...props
}: ReceiptProps) {
  const lineCount = lines.length + (meta?.length ?? 0) + 8;

  return (
    <div
      className={`w-full ${className}`}
      style={{
        filter: 'drop-shadow(0 2px 6px rgb(0 0 0 / .075)) drop-shadow(0 0.5px 1px rgb(0 0 0 / .08))',
        ...style,
      }}
      {...props}
    >
      <div
        className={print ? 'eph-receipt-printing' : undefined}
        style={{
          width: '100%',
          padding: '20px 18px 22px',
          color: '#171716',
          background: `${NOISE}, linear-gradient(180deg, #ffffff, #f5f4f0)`,
          mask: ZIGZAG,
          WebkitMask: ZIGZAG,
          fontFamily: "var(--reading-font, 'Newsreader Variable', Georgia, serif)",
          fontSize: 12.5,
          lineHeight: 1.5,
          animation: print
            ? `eph-receipt-print ${Math.min(lineCount * 0.05, 0.55)}s ease-out both`
            : undefined,
        }}
      >
        <div className="text-center">
          <div className="text-[13.5px] font-semibold tracking-[0.04em] text-[#171716]">{title}</div>
          {subtitle && <div className="mt-0.5 text-[11.5px] text-[#5f5e5a]">{subtitle}</div>}
        </div>

        <div className="my-2.5 border-t border-dashed border-[#2c2b28]/30" />

        {meta && meta.length > 0 && (
          <>
            <dl className="m-0 flex flex-col gap-0.5 text-[11.5px]">
              {meta.map((row) => (
                <div key={row.label} className="flex justify-between gap-3">
                  <dt className="text-[#5f5e5a]">{row.label}</dt>
                  <dd className="m-0 text-right font-medium text-[#171716]">{row.value}</dd>
                </div>
              ))}
            </dl>
            <div className="my-2.5 border-t border-dashed border-[#2c2b28]/30" />
          </>
        )}

        <div className="flex flex-col gap-1.5 text-[12px]">
          {lines.map((row, idx) => (
            <div key={`${row.label}-${idx}`} className="flex justify-between gap-3">
              <span className="text-[#494845]">{row.label}</span>
              <span className="text-right font-medium text-[#171716] shrink-0">{row.value}</span>
            </div>
          ))}
        </div>

        {footer && (
          <>
            <div className="my-2.5 border-t border-dashed border-[#2c2b28]/30" />
            <div className="text-center text-[11px] text-[#5f5e5a]">{footer}</div>
          </>
        )}

        {barcode && (
          <div className="mt-3 text-[#171716]/75">
            <Barcode value={barcode} height={22} />
            <div className="mt-1 text-center text-[10.5px] tracking-[0.06em] text-[#5f5e5a]">
              {barcode}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
