import { useEffect, useRef, type ReactNode } from 'react';
import { useActiveSection } from '../hooks/useActiveSection';

export interface PageSection {
  /** 節の要素のid。目次のリンク先。 */
  id: string;
  label: string;
}

/**
 * 節の多い長いページの目次と本文。広い画面では目次を本文の左に置き、スクロールしても見えたままに
 * する。狭い画面では本文の上で横に並べ、上端に留める。今読んでいる節の項目を強調する。
 * 節の要素には`page-section-anchor`を付けると、目次から移ったときに上端に隠れない。
 */
export function PageWithSections({
  label,
  sections,
  children,
}: {
  /** 目次を読み上げで指す名前（「プロジェクト設定の目次」など）。 */
  label: string;
  sections: readonly PageSection[];
  children: ReactNode;
}) {
  const activeId = useActiveSection(sections.map((section) => section.id));
  const navigation = useRef<HTMLElement>(null);
  // 狭い画面では目次が横にスクロールするので、今の節の項目を見える所へ寄せる。
  useEffect(() => {
    const current = navigation.current?.querySelector<HTMLElement>('[aria-current="location"]');
    current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeId]);
  return (
    <div className="page-with-sections">
      <nav className="page-sections" aria-label={label} ref={navigation}>
        <ul>
          {sections.map((section) => (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                aria-current={section.id === activeId ? 'location' : undefined}
              >
                {section.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="page-sections-body">{children}</div>
    </div>
  );
}
