import type { ReactNode } from 'react';

/** 1つの分布のkeyの図を囲む枠。見出しはkeyで、長いkeyは省略して全体を`title`に置く。 */
export function DistributionCard({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <article className="distribution-card" aria-label={title}>
      <header className="distribution-card-header">
        <h4 className="mono" title={title}>
          {title}
        </h4>
        {actions}
      </header>
      {children}
    </article>
  );
}
