import { useLayoutEffect, useRef, type RefObject } from 'react';
import { scrollLeftToReveal } from '../lib/horizontalScroll';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * 選択が変わるたびに、選んだタブが端から`margin`だけ離れて見えるように、タブの並びを横に
 * スクロールする。URLから開いたタブ、半分切れたまま押したタブ、キーで選んだタブが対象。
 * `layoutKey`はタブの幅を変える内容（後から届く件数など）で、変わったときにも見える位置へ動かす。
 * 画面を開いたときと幅が変わったときはすぐに移り、選択の変更は、利用者が動きを減らす設定にしていな
 * ければ滑らかに動く。
 */
export function useRevealSelectedTab(
  listRef: RefObject<HTMLElement | null>,
  { selectedIndex, margin, layoutKey }: { selectedIndex: number; margin: number; layoutKey: string },
) {
  const revealedIndex = useRef<number | null>(null);
  useLayoutEffect(() => {
    const list = listRef.current;
    const tab = list?.querySelectorAll('[role="tab"]')[selectedIndex];
    if (!list || !tab) return;
    const listLeft = list.getBoundingClientRect().left;
    const tabBox = tab.getBoundingClientRect();
    const itemStart = tabBox.left - listLeft + list.scrollLeft;
    const left = scrollLeftToReveal({
      itemStart,
      itemEnd: itemStart + tabBox.width,
      scrollLeft: list.scrollLeft,
      clientWidth: list.clientWidth,
      margin,
    });
    const selectionChanged = revealedIndex.current !== null && revealedIndex.current !== selectedIndex;
    const glides = selectionChanged && !window.matchMedia(REDUCED_MOTION_QUERY).matches;
    revealedIndex.current = selectedIndex;
    if (left !== list.scrollLeft) list.scrollTo({ left, behavior: glides ? 'smooth' : 'instant' });
  }, [listRef, selectedIndex, margin, layoutKey]);
}
