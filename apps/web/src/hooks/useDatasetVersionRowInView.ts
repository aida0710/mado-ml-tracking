import { useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * 選んだバージョンの行を、表の枠（styles/datasets.cssで高さを抑え、中をスクロールする）の中に
 * 見えるようにする。URLでバージョンを指して開いたとき、選んだ行が枠の下に隠れたままにならない。
 * 表から選び直したときは、表と、そのすぐ下に出る詳細の見出しが画面に入るまでページも動かす
 * （入る範囲は表のscroll-margin）。RegistryLayoutと同じく、ページを開いたときの選択ではページを
 * 動かさない。
 */
export function useDatasetVersionRowInView(
  tableRef: RefObject<HTMLElement | null>,
  selectedVersionId: string | undefined,
) {
  const previousSelection = useRef(selectedVersionId);
  useLayoutEffect(() => {
    const isReselection =
      previousSelection.current !== undefined && previousSelection.current !== selectedVersionId;
    previousSelection.current = selectedVersionId;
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
    if (isReselection) tableRef.current?.scrollIntoView({ block: 'nearest' });
  }, [tableRef, selectedVersionId]);
}
