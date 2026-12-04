/**
 * 節の頭の、画面の上端からの位置。`landingTop`は、目次から移ったときに頭が来る位置（ページの
 * scroll-padding-topと節のscroll-margin-topの和）。
 */
export interface SectionPosition {
  id: string;
  top: number;
  landingTop: number;
}

// 目次から移った直後の節の頭は`landingTop`に来る。端数の丸めや、見出しのすぐ下で止めたスクロールでも、
// その節を読んでいるとみなす幅。見出し1行（約24px）より小さくし、前の節の終わりを読んでいる間は移らない。
const LANDING_TOLERANCE_PX = 16;

// 頭の高さが同じとみなす差。横に並べた節の頭は、端数の丸めで1px未満ずれることがある。
const SAME_ROW_TOLERANCE_PX = 1;

/**
 * 今読んでいる節。頭が移った先の位置（上部バーと目次の下）まで上がってきた節のうち、最後のもの。
 * 横に並べた節は頭の高さが同じでスクロールでは区別できないので、目次で選んだ節（`targetId`）が
 * その並びにあればそれを、無ければ並びの最初の節を示す。ページの終わりでは、後ろの短い節の頭はそこまで上がらない。そのときは、
 * 目次で選んだ節の頭が画面に見えていればそれを、無ければ頭が画面に見えている最後の節を示す。
 */
export function pickReadingSection({
  sections,
  viewportHeight,
  isAtPageEnd,
  targetId,
}: {
  sections: readonly SectionPosition[];
  viewportHeight: number;
  isAtPageEnd: boolean;
  targetId: string | null;
}): string | null {
  const [firstSection] = sections;
  if (!firstSection) return null;
  if (isAtPageEnd) {
    const shownSections = sections.filter((section) => section.top >= 0 && section.top < viewportHeight);
    const target = shownSections.find((section) => section.id === targetId);
    if (target) return target.id;
    const lastShown = shownSections.at(-1);
    if (lastShown) return lastShown.id;
  }
  let reading = firstSection;
  for (const section of sections) {
    if (section.top > section.landingTop + LANDING_TOLERANCE_PX) break;
    reading = section;
  }
  const isInReadingRow = (section: SectionPosition) =>
    Math.abs(section.top - reading.top) < SAME_ROW_TOLERANCE_PX;
  const rowTarget = sections.find((section) => section.id === targetId && isInReadingRow(section));
  const rowStart = sections.find(isInReadingRow) ?? reading;
  return (rowTarget ?? rowStart).id;
}
