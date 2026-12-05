import { useEffect, useState } from 'react';
import { pickReadingSection } from '../lib/readingSection';

// スクロールの位置は端数になることがあり、最後まで下げても高さとの差が1px未満残る。
const PAGE_END_SLACK_PX = 2;

/**
 * ページの中の節（要素のid）のうち、今読んでいるもの。節の目次で今いる場所を示すのに使う。
 * スクロール・画面の大きさ・URLの`#`が変わるたびに、節の頭の位置から選び直す（lib/readingSection）。
 */
export function useActiveSection(sectionIds: readonly string[]): string | null {
  const [activeId, setActiveId] = useState<string | null>(sectionIds[0] ?? null);
  const idsKey = sectionIds.join('\n');
  useEffect(() => {
    const ids = idsKey ? idsKey.split('\n') : [];
    let frame = 0;
    const update = () => {
      frame = 0;
      const elements = ids
        .map((id) => document.getElementById(id))
        .filter((element): element is HTMLElement => element !== null);
      if (!elements.length) return;
      const scroller = document.scrollingElement ?? document.documentElement;
      // 上部バーの分はページ（デザインシステムのhtml）のscroll-padding-topが空ける。
      const pagePaddingTop = Number.parseFloat(getComputedStyle(scroller).scrollPaddingTop) || 0;
      setActiveId(
        pickReadingSection({
          sections: elements.map((element) => ({
            id: element.id,
            top: element.getBoundingClientRect().top,
            landingTop: pagePaddingTop + (Number.parseFloat(getComputedStyle(element).scrollMarginTop) || 0),
          })),
          viewportHeight: window.innerHeight,
          isAtPageEnd: scroller.scrollTop + window.innerHeight >= scroller.scrollHeight - PAGE_END_SLACK_PX,
          // 節のidは英数字だけなので、`#`の後ろをそのまま比べる。
          targetId: window.location.hash.slice(1) || null,
        }),
      );
    };
    // スクロールの間は描画ごとに1回だけ選び直す。
    const scheduleUpdate = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    scheduleUpdate();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate);
    window.addEventListener('hashchange', scheduleUpdate);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('hashchange', scheduleUpdate);
    };
  }, [idsKey]);
  return activeId;
}
