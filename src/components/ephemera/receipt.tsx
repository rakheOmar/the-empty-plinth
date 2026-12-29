import type { HTMLAttributes } from 'react';

export type ReceiptMetaRow = { label: string; value: string };
export type ReceiptLine = { label: string; value: string };

export interface ReceiptProps extends HTMLAttributes<HTMLDivElement> {
  title: string;
  subtitle?: string;
  meta?: ReceiptMetaRow[];
  lines: ReceiptLine[];
  footer?: string;
  barcode?: string | false;
  print?: boolean;
}

export function Receipt({
  title,
  subtitle,
  meta,
  lines,
  footer,
  barcode,
  print = true,
  className = '',
  ...props
}: ReceiptProps) {
  return (
    <div className={`receipt-paper ${className}`} data-print={print || undefined} {...props}>
      <header className="receipt-heading">
        <h3>{title}</h3>
        {subtitle && <p>{subtitle}</p>}
      </header>

      {meta && meta.length > 0 && (
        <dl className="receipt-meta">
          {meta.map((row) => (
            <div key={row.label} className="receipt-line">
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <dl className="receipt-lines">
        {lines.map((row, index) => (
          <div key={`${row.label}-${index}`} className="receipt-line">
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>

      {footer && <p className="receipt-footer">{footer}</p>}
      {barcode && (
        <div className="receipt-reference">
          <span>Reference</span>
          <span>{barcode}</span>
        </div>
      )}
    </div>
  );
}
