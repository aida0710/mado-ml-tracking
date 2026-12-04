import { useId, useRef, type CSSProperties } from 'react';
import { useHiddenEdges } from '../hooks/useHiddenEdges';
import { useRevealSelectedTab } from '../hooks/useRevealSelectedTab';
import { formatCompactNumber } from '../lib/format';
import { useLocale } from '../i18n/useLocale';

// タブが隠れている端をぼかす幅（styles/tabs.css）。選んだタブは端からこの距離だけ離し、
// ぼけて描かれないようにする。
const EDGE_FADE_PX = 32;
const edgeFadeStyle = { '--tab-edge-fade': `${EDGE_FADE_PX}px` } as CSSProperties;

export interface TabItem {
  key: string;
  label: string;
  /** タブの中身の件数。渡すと名前の横に出し、0なら空のタブの見た目にする。読み込み中はundefined。 */
  count?: number;
}

/**
 * タブの並び。収まらないとき（スマートフォン）は横にスクロールする。選んだタブが見える位置まで
 * スクロールし、タブが隠れている端はぼかして続きがあることを示す。
 */
export function Tabs({
  tabs,
  selected,
  onSelect,
  panelId = 'run-tab-panel',
}: {
  tabs: TabItem[];
  selected: string;
  onSelect: (key: string) => void;
  panelId?: string;
}) {
  useLocale();
  const id = useId();
  const container = useRef<HTMLDivElement>(null);
  const selectedIndex = tabs.findIndex((tab) => tab.key === selected);
  // 件数は後から届いてタブの幅を広げ、選んだタブを端のぼかしの下へ押し出す。届いたときにも見える
  // 位置へ動かす。ポーリングで値が変わっただけでは動かさない（利用者が並びを動かしていても戻さない）。
  const countedLayout = tabs.map((tab) => `${tab.key}:${tab.count === undefined ? '' : '#'}`).join('\n');
  useRevealSelectedTab(container, { selectedIndex, margin: EDGE_FADE_PX, layoutKey: countedLayout });
  const hiddenEdges = useHiddenEdges(
    container,
    tabs.map((tab) => `${tab.key}:${tab.label}:${tab.count ?? ''}`).join('\n'),
  );
  return (
    <div
      ref={container}
      className="tabs"
      role="tablist"
      data-hidden-edges={hiddenEdges ?? undefined}
      style={edgeFadeStyle}
      onKeyDown={(event) => {
        const nextIndex =
          event.key === 'ArrowRight'
            ? (selectedIndex + 1) % tabs.length
            : event.key === 'ArrowLeft'
              ? (selectedIndex - 1 + tabs.length) % tabs.length
              : event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? tabs.length - 1
                  : undefined;
        if (nextIndex === undefined) return;
        event.preventDefault();
        const nextTab = tabs[nextIndex];
        if (nextTab) {
          onSelect(nextTab.key);
          container.current?.querySelectorAll<HTMLButtonElement>('button')[nextIndex]?.focus();
        }
      }}
    >
      {tabs.map((tab) => (
        <button
          key={tab.key}
          // タブはフォーム（MarkdownEditor）の中にも置かれるので、切り替えで送信させない。
          type="button"
          id={`${id}-${tab.key}`}
          className={`tab${tab.key === selected ? ' active' : ''}${tab.count === 0 ? ' tab-empty' : ''}`}
          role="tab"
          tabIndex={tab.key === selected ? 0 : -1}
          aria-selected={tab.key === selected}
          aria-controls={panelId}
          // 件数は名前に含めず説明として読ませる。名前（Logsなど）でタブを探す操作や読み上げを変えない。
          aria-describedby={tab.count === undefined ? undefined : `${id}-${tab.key}-count`}
          onClick={() => onSelect(tab.key)}
        >
          {tab.label}
          {tab.count !== undefined && (
            <span id={`${id}-${tab.key}-count`} className="tab-count" aria-hidden="true">
              {formatCompactNumber(tab.count)}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
