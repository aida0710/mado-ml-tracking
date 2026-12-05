/**
 * 節の頭の、画面の上端からの位置。`landingTop`は、目次から移ったときに頭が来る位置（ページの
 * scroll-padding-topと節のscroll-margin-topの和）。
 */
export interface SectionPosition {
  id: string;
  top: number;
  landingTop: number;
}

// 目次から移った直後の節の頭は`landingTop`に来る。端数の丸めで、そこより少し上に止まっても
// 読む帯の中とみなす幅。
const LANDING_TOLERANCE_PX = 16;

// 今読んでいるとみなす帯の下端。`landingTop`から下の画面の高さのうち、上からこの割合まで。
// ホイールでは見出しがちょうど`landingTop`には止まらないので、見出しが画面の上の方に来たら、
// 前の節の終わりが少し上に残っていても新しい節を示す。
const READING_ZONE_RATIO = 0.25;

// 頭の高さが同じとみなす差。横に並べた節の頭は、端数の丸めで1px未満ずれることがある。
const SAME_ROW_TOLERANCE_PX = 1;

/**
 * 今読んでいる節。
 * - ページの終わりでは、後ろの短い節の頭は上まで上がらない。目次で選んだ節（`targetId`）の頭が
 *   画面に見えていればそれを、無ければ頭が画面に見えている最後の節を示す。
 * - ほかは、頭が読む帯（`landingTop`のすぐ上から画面の上の方まで）にある最初の節。短い節では次の節の
 *   頭も帯に入るので、最初のものを選ぶ。帯に頭が無ければ、頭が帯より上に過ぎた最後の節（長い節の途中）。
 * - 横に並べた節は頭の高さが同じでスクロールでは区別できないので、目次で選んだ節がその並びにあれば
 *   それを、無ければ並びの最初の節を示す。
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
    const shownTarget = shownSections.find((section) => section.id === targetId);
    if (shownTarget) return shownTarget.id;
    const lastShown = shownSections.at(-1);
    if (lastShown) return lastShown.id;
  }
  const zoneTop = (section: SectionPosition) => section.landingTop - LANDING_TOLERANCE_PX;
  const zoneBottom = (section: SectionPosition) =>
    section.landingTop + (viewportHeight - section.landingTop) * READING_ZONE_RATIO;
  const reading =
    sections.find((section) => section.top >= zoneTop(section) && section.top <= zoneBottom(section)) ??
    sections.findLast((section) => section.top < zoneTop(section)) ??
    firstSection;
  const isInReadingRow = (section: SectionPosition) =>
    Math.abs(section.top - reading.top) < SAME_ROW_TOLERANCE_PX;
  const rowTarget = sections.find((section) => section.id === targetId && isInReadingRow(section));
  const rowStart = sections.find(isInReadingRow) ?? reading;
  return (rowTarget ?? rowStart).id;
}
