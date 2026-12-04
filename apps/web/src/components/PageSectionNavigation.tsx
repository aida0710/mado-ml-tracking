import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useActiveSection } from '../hooks/useActiveSection';

export interface PageSection {
  /** 節の要素のid。目次のリンク先。 */
  id: string;
  label: string;
}

/** 目次の組。見出し（`label`）の下に、ページで隣り合う節を並べる。 */
export interface PageSectionGroup {
  label: string;
  sections: readonly PageSection[];
}

/** 組に分けない目次は節を並べるだけ、組に分ける目次は組を並べる。どちらもページの並びのとおり。 */
type PageSectionContents =
  | { sections: readonly PageSection[]; groups?: never }
  | { groups: readonly PageSectionGroup[]; sections?: never };

function PageSectionLinks({
  sections,
  activeId,
}: {
  sections: readonly PageSection[];
  activeId: string | null;
}) {
  return sections.map((section) => (
    <li key={section.id}>
      <a href={`#${section.id}`} aria-current={section.id === activeId ? 'location' : undefined}>
        {section.label}
      </a>
    </li>
  ));
}

/**
 * 節の多い長いページの目次と本文。広い画面では目次を本文の左に置き、スクロールしても見えたままに
 * する。狭い画面では本文の上で横に並べ、上端に留める。今読んでいる節の項目を強調する。
 * `groups`を渡すと、項目を組の見出しの下に分けて並べる（見出しはリンクにしない）。
 * 節の要素には`page-section-anchor`を付けると、目次から移ったときに上端に隠れない。
 */
export function PageWithSections({
  label,
  children,
  ...contents
}: {
  /** 目次を読み上げで指す名前（「プロジェクト設定の目次」など）。 */
  label: string;
  children: ReactNode;
} & PageSectionContents) {
  const groups = contents.groups ?? null;
  const sections = contents.groups
    ? contents.groups.flatMap((group) => group.sections)
    : contents.sections;
  const activeId = useActiveSection(sections.map((section) => section.id));
  const navigation = useRef<HTMLElement>(null);
  const groupIdPrefix = useId();
  // 狭い画面では目次が横にスクロールするので、今の節の項目を見える所へ寄せる。
  useEffect(() => {
    const current = navigation.current?.querySelector<HTMLElement>('[aria-current="location"]');
    current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeId]);
  return (
    <div className="page-with-sections">
      <nav className="page-sections" aria-label={label} ref={navigation}>
        <ul>
          {groups ? (
            groups.map((group, index) => {
              const labelId = `${groupIdPrefix}-group-${index}`;
              return (
                <li key={group.label} className="page-sections-group">
                  <span id={labelId} className="page-sections-group-label">
                    {group.label}
                  </span>
                  <ul aria-labelledby={labelId}>
                    <PageSectionLinks sections={group.sections} activeId={activeId} />
                  </ul>
                </li>
              );
            })
          ) : (
            <PageSectionLinks sections={sections} activeId={activeId} />
          )}
        </ul>
      </nav>
      <div className="page-sections-body">{children}</div>
    </div>
  );
}
