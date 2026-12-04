import { useLayoutEffect, type RefObject } from 'react';

/**
 * 選んだバージョンの行を、表の枠（styles/datasets.cssで高さを抑え、中をスクロールする）の中に
 * 見えるようにする。URLでバージョンを指して開いたとき、選んだ行が枠の下に隠れたままにならない。
 * ページ全体はスクロールしない（枠の中だけを動かす）。
 */
export function useDatasetVersionRowInView(
  tableRef: RefObject<HTMLElement | null>,
  selectedVersionId: string | undefined,
) {
  useLayoutEffect(() => {
    const scrollBox = tableRef.current?.querySelector<HTMLElement>('.table-scroll');
    const row = scrollBox?.querySelector<HTMLElement>('tbody tr.selected');
    if (!scrollBox || !row) return;
    // 見出しの行は枠の上に貼り付いて、その下の行を隠す。
    const headerHeight = scrollBox.querySelector('thead')?.getBoundingClientRect().height ?? 0;
    const boxRect = scrollBox.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    const visibleTop = boxRect.top + headerHeight;
    if (rowRect.top < visibleTop) scrollBox.scrollTop -= visibleTop - rowRect.top;
    else if (rowRect.bottom > boxRect.bottom) scrollBox.scrollTop += rowRect.bottom - boxRect.bottom;
  }, [tableRef, selectedVersionId]);
}
